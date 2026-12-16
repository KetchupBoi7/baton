import { contextBridge, ipcRenderer } from 'electron';
import type { RelayApi } from '../core/messages';

/** The Relay window's only way to talk to the app. */
const api: RelayApi = {
  command: (cmd) => ipcRenderer.invoke('relay:command', cmd),
  snapshot: (convId) => ipcRenderer.invoke('relay:snapshot', convId),
  onChange: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('relay:changed', listener);
    return () => ipcRenderer.removeListener('relay:changed', listener);
  },
  onOpenChat: (cb) => {
    const listener = (_e: unknown, id: string) => cb(id);
    ipcRenderer.on('relay:open-chat', listener);
    return () => ipcRenderer.removeListener('relay:open-chat', listener);
  },
};
contextBridge.exposeInMainWorld('relay', api);
