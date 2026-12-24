import { contextBridge, ipcRenderer } from 'electron';
import { FolderEntry, Settings, Track } from '../shared/types';

const api = {
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:save', partial),
  pickFolder: (): Promise<FolderEntry | null> => ipcRenderer.invoke('folders:pick'),
  removeFolder: (folderPath: string): Promise<Settings> => ipcRenderer.invoke('folders:remove', folderPath),
  setActiveFolder: (folderPath: string): Promise<Settings> => ipcRenderer.invoke('folders:setActive', folderPath),
  openFolder: (folderPath: string): Promise<void> => ipcRenderer.invoke('folders:open', folderPath),
  scanFolder: (folderPath: string): Promise<Track[]> => ipcRenderer.invoke('tracks:scan', folderPath),
  onMediaKey: (callback: (key: 'next' | 'prev' | 'playpause' | 'stop') => void): void => {
    const map: Record<string, 'next' | 'prev' | 'playpause' | 'stop'> = {
      'media:next': 'next',
      'media:prev': 'prev',
      'media:playpause': 'playpause',
      'media:stop': 'stop'
    };
    for (const channel of Object.keys(map)) {
      ipcRenderer.on(channel, () => callback(map[channel]));
    }
  },
  onVolumeAdjust: (callback: (direction: 'up' | 'down') => void): void => {
    ipcRenderer.on('volume:adjust', (_e, direction: 'up' | 'down') => callback(direction));
  }
};

contextBridge.exposeInMainWorld('mp4', api);