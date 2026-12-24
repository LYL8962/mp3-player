import { Track } from '../shared/types';

/**
 * Threshold-random track selector.
 *
 * A track that has been played becomes ineligible until at least
 * `ceil(thresholdPercent / 100 * N)` plays have happened since
 * (N = playlist size). When no track is eligible (possible with small
 * playlists), the least-recently-played track is chosen as a fallback.
 * Counters reset per session.
 */
export class ThresholdSelector {
  private tracks: Track[] = [];
  /** Plays that have happened since each track was last selected (by index). */
  private sinceLast: number[] = [];
  /** Monotonic play counter for tie-breaking least-recently-played. */
  private lastPlayedAt: number[] = [];
  private totalPlays = 0;
  private thresholdPercent: number;
  private random: () => number;

  constructor(tracks: Track[], thresholdPercent: number, random: () => number = Math.random) {
    this.tracks = tracks;
    this.thresholdPercent = thresholdPercent;
    this.random = random;
    this.reset();
  }

  reset(): void {
    this.sinceLast = this.tracks.map(() => 0);
    this.lastPlayedAt = this.tracks.map(() => -1);
    this.totalPlays = 0;
  }

  setThreshold(thresholdPercent: number): void {
    this.thresholdPercent = thresholdPercent;
  }

  get size(): number {
    return this.tracks.length;
  }

  get plays(): number {
    return this.totalPlays;
  }

  get requiredCooldown(): number {
    return Math.ceil((this.thresholdPercent / 100) * this.tracks.length);
  }

  get eligibleCount(): number {
    const req = this.requiredCooldown;
    return this.sinceLast.filter(s => s >= req).length;
  }

  /** Pick the next track and record it as played. Returns null when playlist is empty. */
  next(): Track | null {
    if (this.tracks.length === 0) return null;
    const req = this.requiredCooldown;
    const eligible: number[] = [];
    for (let i = 0; i < this.sinceLast.length; i++) {
      if (this.sinceLast[i] >= req) eligible.push(i);
    }

    let chosen: number;
    if (eligible.length > 0) {
      chosen = eligible[Math.floor(this.random() * eligible.length) % eligible.length];
    } else {
      // Fallback: pick randomly among the least-recently-played tracks
      // (oldest lastPlayedAt wins; never-selected tracks have -1 so they
      // go first). Random tie-break keeps the first pick of a session random.
      let minAt = this.lastPlayedAt[0];
      for (let i = 1; i < this.lastPlayedAt.length; i++) {
        if (this.lastPlayedAt[i] < minAt) minAt = this.lastPlayedAt[i];
      }
      const oldest: number[] = [];
      for (let i = 0; i < this.lastPlayedAt.length; i++) {
        if (this.lastPlayedAt[i] === minAt) oldest.push(i);
      }
      chosen = oldest[Math.floor(this.random() * oldest.length) % oldest.length];
    }

    this.sinceLast[chosen] = 0;
    for (let i = 0; i < this.sinceLast.length; i++) {
      if (i !== chosen) this.sinceLast[i]++;
    }
    this.lastPlayedAt[chosen] = this.totalPlays;
    this.totalPlays++;
    return this.tracks[chosen];
  }
}