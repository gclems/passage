import { electronAPI } from "@electron-toolkit/preload";
import { contextBridge, ipcRenderer } from "electron";

// Custom APIs for renderer
const api = {
	pickProject: (): Promise<string | null> => ipcRenderer.invoke("project:pick"),
	onProjectOpen: (callback: (path: string) => void): (() => void) => {
		const listener = (_event: Electron.IpcRendererEvent, path: string): void =>
			callback(path);
		ipcRenderer.on("project:open", listener);
		return () => ipcRenderer.removeListener("project:open", listener);
	},
	onProjectClose: (callback: () => void): (() => void) => {
		const listener = (): void => callback();
		ipcRenderer.on("project:close", listener);
		return () => ipcRenderer.removeListener("project:close", listener);
	},
	notifyRouteChange: (pathname: string): void =>
		ipcRenderer.send("route:changed", pathname),
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
	try {
		contextBridge.exposeInMainWorld("electron", electronAPI);
		contextBridge.exposeInMainWorld("api", api);
	} catch (error) {
		console.error(error);
	}
} else {
	// @ts-expect-error (define in dts)
	window.electron = electronAPI;
	// @ts-expect-error (define in dts)
	window.api = api;
}
