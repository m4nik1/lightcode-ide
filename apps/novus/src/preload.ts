import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  openFolder: () => ipcRenderer.invoke("dialog.openFolder"),
  setTheme: (theme: "novus" | "light" | "dark") =>
    ipcRenderer.invoke("theme:set", theme),
});