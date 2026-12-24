import * as fs from 'fs';
import * as path from 'path';
import { Track } from '../shared/types';

const AUDIO_EXTENSIONS = new Set(['.mp3']);

export function scanFolder(folderPath: string): Track[] {
  const tracks: Track[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(folderPath, { withFileTypes: true });
  } catch {
    return tracks;
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    tracks.push({
      path: path.join(folderPath, entry.name),
      name: entry.name,
      folderPath
    });
  }
  return tracks.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}