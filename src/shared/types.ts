export interface FolderEntry {
  path: string;
  label: string;
}

export interface Settings {
  folders: FolderEntry[];
  activeFolder: string | null;
  thresholdPercent: number;
  autoPlay: boolean;
  volume: number;
}

export interface Track {
  path: string;
  name: string;
  folderPath: string;
}

export const DEFAULT_SETTINGS: Settings = {
  folders: [],
  activeFolder: null,
  thresholdPercent: 75,
  autoPlay: true,
  volume: 1.0
};