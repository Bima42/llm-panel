import { contextBridge } from "electron";
import { exposeIPC } from "./ipc/client";
import type { ElectronAPI } from "./ipc/types";

contextBridge.exposeInMainWorld("env", {
  isMac: process.platform === "darwin",
});

exposeIPC();

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
