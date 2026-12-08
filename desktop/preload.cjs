'use strict';

/**
 * The renderer is the same web app, so the preload stays deliberately small.
 * `wetokenDesktop` just advertises the shell; `wetokenCodex` is the bridge to
 * the bundled Codex engine and is absent in a normal browser tab.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wetokenDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
});

const call = (op, payload) => ipcRenderer.invoke('codex:call', { op, payload });

/** 顶部菜单里那些属于窗口本身的操作 */
contextBridge.exposeInMainWorld('wetokenTitlebar', {
  invoke: (action) => ipcRenderer.invoke('titlebar:invoke', action),
  theme: (color, symbolColor) => ipcRenderer.invoke('titlebar:theme', { color, symbolColor }),
});

contextBridge.exposeInMainWorld('wetokenCodex', {
  isCodex: true,
  status: () => call('status'),
  settings: () => call('settings'),
  saveSettings: (patch) => call('settings:save', patch),
  pickFolder: () => call('pickFolder'),
  openFolder: (target) => call('openFolder', target),
  listThreads: (params) => call('threads', params),
  readThread: (threadId) => call('thread:read', threadId),
  startThread: (params) => call('thread:start', params),
  resumeThread: (threadId) => call('thread:resume', threadId),
  startTurn: (params) => call('turn:start', params),
  interrupt: (params) => call('turn:interrupt', params),
  steer: (params) => call('turn:steer', params),
  respond: (id, decision) => call('approval:respond', { id, decision }),
  onEvent: (handler) => {
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on('codex:event', listener);
    return () => ipcRenderer.removeListener('codex:event', listener);
  },
});
