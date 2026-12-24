import { FolderEntry, Settings, Track } from '../shared/types';
import { ThresholdSelector } from '../shared/selector';

interface Mp4Api {
  getSettings(): Promise<Settings>;
  saveSettings(partial: Partial<Settings>): Promise<Settings>;
  pickFolder(): Promise<FolderEntry | null>;
  removeFolder(folderPath: string): Promise<Settings>;
  setActiveFolder(folderPath: string): Promise<Settings>;
  openFolder(folderPath: string): Promise<void>;
  scanFolder(folderPath: string): Promise<Track[]>;
  onMediaKey(callback: (key: 'next' | 'prev' | 'playpause' | 'stop') => void): void;
  onVolumeAdjust(callback: (direction: 'up' | 'down') => void): void;
}

declare global {
  interface Window {
    mp4: Mp4Api;
  }
}

const audio = document.getElementById('audio') as HTMLAudioElement;
const folderList = document.getElementById('folder-list') as HTMLUListElement;
const songList = document.getElementById('song-list') as HTMLUListElement;
const songListTitle = document.getElementById('song-list-title') as HTMLHeadingElement;
const thresholdSlider = document.getElementById('threshold') as HTMLInputElement;
const thresholdValue = document.getElementById('threshold-value') as HTMLSpanElement;
const poolInfo = document.getElementById('pool-info') as HTMLParagraphElement;
const autoplayCheckbox = document.getElementById('autoplay') as HTMLInputElement;
const trackName = document.getElementById('track-name') as HTMLDivElement;
const playStats = document.getElementById('play-stats') as HTMLSpanElement;
const btnAddFolder = document.getElementById('btn-add-folder') as HTMLButtonElement;
const btnRescan = document.getElementById('btn-rescan') as HTMLButtonElement;
const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
const btnPrev = document.getElementById('btn-prev') as HTMLButtonElement;
const progressTrack = document.getElementById('progress-track') as HTMLDivElement;
const progressFill = document.getElementById('progress-fill') as HTMLDivElement;
const progressHandle = document.getElementById('progress-handle') as HTMLDivElement;
const timeCurrent = document.getElementById('time-current') as HTMLSpanElement;
const timeTotal = document.getElementById('time-total') as HTMLSpanElement;
const btnPlaypause = document.getElementById('btn-playpause') as HTMLButtonElement;
const volumeSlider = document.getElementById('volume') as HTMLInputElement;
const volumeValue = document.getElementById('volume-value') as HTMLSpanElement;
const volumeIcon = document.getElementById('volume-icon') as HTMLSpanElement;

let settings: Settings;
let tracks: Track[] = [];
let selector: ThresholdSelector | null = null;
let current: Track | null = null;
let history: string[] = [];
let historyIndex = -1;
let playedThisSession = new Set<string>();

// --- Settings & folders ---

async function refreshSettings(): Promise<void> {
  settings = await window.mp4.getSettings();
  thresholdSlider.value = String(settings.thresholdPercent);
  thresholdValue.textContent = `${settings.thresholdPercent}%`;
  autoplayCheckbox.checked = settings.autoPlay;
  audio.volume = settings.volume;
  updateVolumeUI();
  renderFolders();
}

function updateVolumeUI(): void {
  const pct = Math.round(audio.volume * 100);
  volumeSlider.value = String(pct);
  volumeValue.textContent = `${pct}%`;
  // Speaker glyph reflects the level: muted, low, or full.
  volumeIcon.textContent = pct === 0 ? '🔇' : pct < 50 ? '🔉' : '🔊';
}

function renderFolders(): void {
  folderList.innerHTML = '';
  for (const folder of settings.folders) {
    const li = document.createElement('li');
    if (folder.path === settings.activeFolder) li.classList.add('active');
    li.title = folder.path;

    const label = document.createElement('span');
    label.textContent = folder.label;
    li.appendChild(label);

    const pathSpan = document.createElement('span');
    pathSpan.className = 'folder-path';
    pathSpan.textContent = folder.path;
    li.appendChild(pathSpan);

    const remove = document.createElement('button');
    remove.className = 'remove';
    remove.textContent = '✕';
    remove.title = 'Remove folder';
    remove.addEventListener('click', async (e) => {
      e.stopPropagation();
      settings = await window.mp4.removeFolder(folder.path);
      if (folder.path === settings.activeFolder) {
        await loadActivePlaylist();
      } else {
        renderFolders();
      }
    });
    li.appendChild(remove);

    li.addEventListener('click', async () => {
      if (folder.path === settings.activeFolder) return;
      settings = await window.mp4.setActiveFolder(folder.path);
      renderFolders();
      await loadActivePlaylist();
    });

    li.addEventListener('dblclick', () => { window.mp4.openFolder(folder.path); });
    folderList.appendChild(li);
  }
}

async function loadActivePlaylist(): Promise<void> {
  renderFolders();
  if (!settings.activeFolder) {
    tracks = [];
    selector = null;
    current = null;
    history = [];
    audio.removeAttribute('src');
    trackName.textContent = 'Add a folder to get started';
      renderSongList();
    updateStats();
    return;
  }
  tracks = await window.mp4.scanFolder(settings.activeFolder);
  selector = new ThresholdSelector(tracks, settings.thresholdPercent);
  current = null;
  history = [];
  historyIndex = -1;
  playedThisSession = new Set();
  renderSongList();
  updateStats();
  if (tracks.length > 0) {
    playNext();
  } else {
    trackName.textContent = 'No MP3 files in this folder';
  }
}

// --- Playback ---

function startPlayback(track: Track): void {
  current = track;
  audio.src = 'media-file:///' + track.path.replace(/\\/g, '/');
  audio.play().catch(() => { /* autoplay policy: user can press play */ });
  trackName.textContent = track.name;
  trackName.title = track.path;
  playedThisSession.add(track.path);
  renderSongList();
  updateStats();
}

function playTrack(track: Track): void {
  // Manual picks from the song list start a fresh history branch.
  history = [];
  historyIndex = -1;
  startPlayback(track);
}

function playNext(): void {
  if (!selector || selector.size === 0) return;
  const track = selector.next();
  if (!track) return;
  // A fresh Next discards any forward history from Prev navigation.
  history = history.slice(0, historyIndex + 1);
  history.push(track.path);
  if (history.length > 50) history.shift();
  historyIndex = history.length - 1;
  startPlayback(track);
}

function playPrev(): void {
  if (historyIndex <= 0) return;
  historyIndex--;
  const pathStr = history[historyIndex];
  const track = tracks.find(t => t.path === pathStr);
  if (!track) return;
  startPlayback(track);
}

audio.addEventListener('ended', () => {
  if (!settings.autoPlay) return;
  // If the user had gone back with Prev, continue forward through history.
  if (historyIndex < history.length - 1) {
    historyIndex++;
    const pathStr = history[historyIndex];
    const track = tracks.find(t => t.path === pathStr);
    if (track) { startPlayback(track); return; }
  }
  playNext();
});

// --- Seek bar (custom progress bar over the native audio controls) ---

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function updateSeekbar(): void {
  const dur = audio.duration;
  timeCurrent.textContent = formatTime(audio.currentTime);
  timeTotal.textContent = formatTime(dur);
  const pct = Number.isFinite(dur) && dur > 0 ? (audio.currentTime / dur) * 100 : 0;
  progressFill.style.width = `${pct}%`;
  progressHandle.style.left = `${pct}%`;
}

// Map a pointer event's X position to a fraction of the bar.
function fractionFromEvent(e: MouseEvent | PointerEvent): number {
  const rect = progressTrack.getBoundingClientRect();
  if (rect.width === 0) return 0;
  return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
}

// While dragging, show the pending position without touching playback;
// the actual seek happens on release.
let dragging = false;

function renderDragPreview(fraction: number): void {
  const pct = fraction * 100;
  progressFill.style.width = `${pct}%`;
  progressHandle.style.left = `${pct}%`;
  timeCurrent.textContent = formatTime(fraction * (audio.duration || 0));
}

progressTrack.addEventListener('pointerdown', (e) => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  dragging = true;
  progressTrack.setPointerCapture(e.pointerId);
  renderDragPreview(fractionFromEvent(e));
});

progressTrack.addEventListener('pointermove', (e) => {
  if (dragging) {
    renderDragPreview(fractionFromEvent(e));
  } else if (Number.isFinite(audio.duration) && audio.duration > 0) {
    progressTrack.title = formatTime(fractionFromEvent(e) * audio.duration);
  }
});

progressTrack.addEventListener('pointerup', (e) => {
  if (!dragging) return;
  dragging = false;
  const fraction = fractionFromEvent(e);
  // MP3 duration is an estimate and often slightly overstates the real
  // length; a click near the end can otherwise seek past the end and
  // trigger the 'ended' handler (jumping to the next track).
  audio.currentTime = Math.min(fraction * audio.duration, Math.max(0, audio.duration - 0.25));
  updateSeekbar();
});

progressTrack.addEventListener('pointercancel', () => { dragging = false; updateSeekbar(); });

audio.addEventListener('timeupdate', updateSeekbar);
audio.addEventListener('loadedmetadata', updateSeekbar);
audio.addEventListener('durationchange', updateSeekbar);
audio.addEventListener('play', updateSeekbar);
audio.addEventListener('pause', updateSeekbar);
audio.addEventListener('emptied', () => {
  // New track loading: reset bar to the start.
  timeCurrent.textContent = '0:00';
  timeTotal.textContent = '0:00';
  progressFill.style.width = '0%';
  progressHandle.style.left = '0%';
});

// --- Controls ---

btnNext.addEventListener('click', playNext);
btnPrev.addEventListener('click', playPrev);
btnPlaypause.addEventListener('click', () => { if (audio.paused) audio.play(); else audio.pause(); });

btnAddFolder.addEventListener('click', async () => {
  const entry = await window.mp4.pickFolder();
  if (!entry) return;
  settings = await window.mp4.getSettings();
  renderFolders();
  if (entry.path === settings.activeFolder || !settings.activeFolder) {
    await loadActivePlaylist();
  }
});

btnRescan.addEventListener('click', loadActivePlaylist);

thresholdSlider.addEventListener('input', () => {
  thresholdValue.textContent = `${thresholdSlider.value}%`;
  if (selector) selector.setThreshold(Number(thresholdSlider.value));
  updateStats();
});

thresholdSlider.addEventListener('change', async () => {
  settings = await window.mp4.saveSettings({ thresholdPercent: Number(thresholdSlider.value) });
});

autoplayCheckbox.addEventListener('change', async () => {
  settings = await window.mp4.saveSettings({ autoPlay: autoplayCheckbox.checked });
});

volumeSlider.addEventListener('input', () => {
  audio.volume = Number(volumeSlider.value) / 100;
});

// Play button shows ▶ when paused and ⏸ (square) while playing.
function updatePlayButton(): void {
  btnPlaypause.textContent = audio.paused ? '▶' : '⏸';
}
audio.addEventListener('play', updatePlayButton);
audio.addEventListener('pause', updatePlayButton);

audio.addEventListener('volumechange', () => {
  updateVolumeUI();
  void window.mp4.saveSettings({ volume: audio.volume });
});

// Global media keys (registered in the main process) work even when this
// window is not focused.
window.mp4.onMediaKey((key) => {
  if (key === 'next') playNext();
  else if (key === 'prev') playPrev();
  else if (key === 'playpause') { if (audio.paused) audio.play(); else audio.pause(); }
  else if (key === 'stop') { audio.pause(); audio.currentTime = 0; }
});

// Alt + media fast-forward/rewind is detected in the main process and sent
// here as a player-only volume adjustment (5% steps).
const VOLUME_STEP = 0.05;
window.mp4.onVolumeAdjust((direction) => {
  const delta = direction === 'up' ? VOLUME_STEP : -VOLUME_STEP;
  audio.volume = Math.min(1, Math.max(0, Math.round((audio.volume + delta) * 100) / 100));
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (audio.paused) audio.play(); else audio.pause();
  } else if (e.code === 'ArrowRight' || e.key === 'n') {
    playNext();
  } else if (e.code === 'ArrowLeft' || e.key === 'p') {
    playPrev();
  } else if (e.code === 'KeyF') {
    if (document.fullscreenElement) document.exitFullscreen();
    else audio.requestFullscreen();
  }
});

// --- Rendering helpers ---

function renderSongList(): void {
  songList.innerHTML = '';
  const folder = settings.folders.find(f => f.path === settings.activeFolder);
  songListTitle.textContent = folder ? `${folder.label} (${tracks.length})` : 'Songs';
  if (tracks.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = settings.activeFolder ? 'No MP3 files in this folder' : 'Add a folder to see its songs';
    songList.appendChild(li);
    return;
  }
  tracks.forEach((track, i) => {
    const li = document.createElement('li');
    const isCurrent = current !== null && track.path === current.path;
    if (isCurrent) li.classList.add('current');
    else if (playedThisSession.has(track.path)) li.classList.add('played');

    const idx = document.createElement('span');
    idx.className = 'idx';
    idx.textContent = String(i + 1);
    li.appendChild(idx);

    const status = document.createElement('span');
    status.className = 'status';
    status.textContent = isCurrent ? '▶' : playedThisSession.has(track.path) ? '✓' : '';
    li.appendChild(status);

    const name = document.createElement('span');
    name.textContent = track.name;
    li.appendChild(name);

    li.title = track.path;
    li.addEventListener('click', () => playTrack(track));
    songList.appendChild(li);
  });
  // Keep the current song in view.
  const currentEl = songList.querySelector('li.current');
  if (currentEl) currentEl.scrollIntoView({ block: 'nearest' });
}

function updateStats(): void {
  if (!selector || selector.size === 0) {
    poolInfo.textContent = '';
    playStats.textContent = '';
    return;
  }
  poolInfo.textContent =
    `Pool: ${selector.eligibleCount}/${selector.size} eligible · cooldown ${selector.requiredCooldown} plays`;
  playStats.textContent = `${selector.plays} played this session`;
}

refreshSettings().then(loadActivePlaylist);
