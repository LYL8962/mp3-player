import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { DEFAULT_SETTINGS, Settings } from '../shared/types';

let cache: Settings | null = null;

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function loadSettings(): Settings {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<Settings>;
    cache = {
      folders: Array.isArray(parsed.folders) ? parsed.folders.filter(
        f => typeof f.path === 'string' && typeof f.label === 'string'
      ) : [],
      activeFolder: typeof parsed.activeFolder === 'string' ? parsed.activeFolder : null,
      thresholdPercent: clampPercent(
        typeof parsed.thresholdPercent === 'number' ? parsed.thresholdPercent : DEFAULT_SETTINGS.thresholdPercent
      ),
      autoPlay: typeof parsed.autoPlay === 'boolean' ? parsed.autoPlay : DEFAULT_SETTINGS.autoPlay,
      volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : DEFAULT_SETTINGS.volume
    };
  } catch {
    cache = { ...DEFAULT_SETTINGS, folders: [] };
  }
  return cache;
}

export function saveSettings(settings: Settings): Settings {
  cache = settings;
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
  return settings;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}