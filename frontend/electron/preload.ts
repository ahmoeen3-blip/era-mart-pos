import { contextBridge, ipcRenderer } from "electron";

// Exposed to the renderer as window.eraMartDesktop. The renderer never talks to SQLite or
// the filesystem directly — every call goes through these narrow, purpose-built IPC
// channels handled in main.ts, which is the standard safe pattern for contextIsolation.
contextBridge.exposeInMainWorld("eraMartDesktop", {
  platform: process.platform,
  version: process.env.npm_package_version || "1.0.0",
  offline: {
    queueSale: (apiBase: string, authToken: string, payload: unknown) =>
      ipcRenderer.invoke("offline:queue-sale", { apiBase, authToken, payload }),
    countPending: () => ipcRenderer.invoke("offline:count-pending"),
    listPending: () => ipcRenderer.invoke("offline:list-pending"),
    sync: () => ipcRenderer.invoke("offline:sync"),
    clearSynced: () => ipcRenderer.invoke("offline:clear-synced"),
  },
});
