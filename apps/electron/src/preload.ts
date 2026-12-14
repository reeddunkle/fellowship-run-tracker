import { contextBridge, ipcRenderer } from "electron";

import { ELECTRON_IPC_CHANNEL } from "@/ipc/electron-ipc-channel.ts";

contextBridge.exposeInMainWorld("electronAPI", {
  appState: {
    request: (request: unknown) => {
      return ipcRenderer.invoke(ELECTRON_IPC_CHANNEL.APP_STATE_RPC, request);
    },
  },
  files: {
    chooseDirectory: (options: { readonly defaultPath: string }) => {
      return ipcRenderer.invoke(
        ELECTRON_IPC_CHANNEL.FILE_CHOOSE_DIRECTORY,
        options,
      );
    },
  },
  log: (entry: unknown) => {
    ipcRenderer.send(ELECTRON_IPC_CHANNEL.LOG_WRITE, entry);
  },
  logs: {
    openFolder: () => {
      return ipcRenderer.invoke(ELECTRON_IPC_CHANNEL.LOGS_OPEN_FOLDER);
    },
  },
  resizeWindowToContent: ({
    height,
    width,
  }: {
    readonly height: number;
    readonly width: number;
  }) => {
    return ipcRenderer.invoke(ELECTRON_IPC_CHANNEL.RESIZE_WINDOW_TO_CONTENT, {
      height,
      width,
    });
  },
  showWindow: () => {
    ipcRenderer.send(ELECTRON_IPC_CHANNEL.SHOW_WINDOW);
  },
});
