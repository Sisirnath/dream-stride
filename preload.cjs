const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("dreamStride", {
  state: () => ipcRenderer.invoke("state"),
  act: (name, payload) => ipcRenderer.invoke("act", name, payload),
  onState: (fn) => ipcRenderer.on("state", (_, s) => fn(s)),
});
