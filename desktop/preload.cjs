'use strict';

/**
 * The renderer is the same web app, so the preload stays deliberately small:
 * it only advertises that we're running inside the desktop shell, which lets
 * the UI (if it ever wants to) hide web-only affordances.
 */

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('wetokenDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
});
