import { electronAPI } from "@electron-toolkit/preload";
import type { BookTarget } from "@shared/books";
import type { Locale } from "@shared/i18n";
import { contextBridge, ipcRenderer } from "electron";

import type {
	ExportProgress,
	ExportRequest,
	ExportResult,
	PreviewRequest,
	PreviewResult,
} from "./exporter";
import type {
	NewProjectCheck,
	NewProjectInput,
	NewProjectResult,
} from "./project";
import type { DirectoryEntry, DraftFile, FsRoot } from "./project-fs";
import type { RecentProject } from "./recent-projects";
import type { UnsavedChoice } from "./unsaved-changes";
import type { UpdateNotice, UpdateProgress } from "./updater";
import type {
	CreateVersionResult,
	RestoreVersionRequest,
	RestoreVersionResult,
	VersionContent,
	VersionPage,
	VersionText,
} from "./versions";

// Custom APIs for renderer
const api = {
	pickDirectory: (): Promise<string | null> =>
		ipcRenderer.invoke("dialog:pickDirectory"),
	pickProject: (): Promise<string | null> => ipcRenderer.invoke("project:pick"),
	takePendingProject: (): Promise<string | null> =>
		ipcRenderer.invoke("project:takePending"),
	checkNewProject: (input: NewProjectInput): Promise<NewProjectCheck> =>
		ipcRenderer.invoke("project:check", input),
	createProject: (input: NewProjectInput): Promise<NewProjectResult> =>
		ipcRenderer.invoke("project:create", input),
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
	projectFs: {
		open: (projectFile: string): Promise<FsRoot> =>
			ipcRenderer.invoke("projectFs:open", projectFile),
		close: (): Promise<void> => ipcRenderer.invoke("projectFs:close"),
		readTree: (): Promise<FsRoot> => ipcRenderer.invoke("projectFs:readTree"),
		readFile: (path: string): Promise<string> =>
			ipcRenderer.invoke("projectFs:readFile", path),
		writeFile: (path: string, content: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:writeFile", path, content),
		createFile: (path: string, content?: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:createFile", path, content),
		createDirectory: (path: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:createDirectory", path),
		listDirectory: (path: string): Promise<DirectoryEntry[]> =>
			ipcRenderer.invoke("projectFs:listDirectory", path),
		rename: (from: string, to: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:rename", from, to),
		delete: (path: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:delete", path),
		createBook: (title: string): Promise<string> =>
			ipcRenderer.invoke("projectFs:createBook", title),
		moveBook: (name: string, target: BookTarget): Promise<void> =>
			ipcRenderer.invoke("projectFs:moveBook", name, target),
		deleteBook: (name: string, expected: DirectoryEntry[]): Promise<void> =>
			ipcRenderer.invoke("projectFs:deleteBook", name, expected),
		unlistBook: (name: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:unlistBook", name),
		listDrafts: (): Promise<DraftFile[]> =>
			ipcRenderer.invoke("projectFs:listDrafts"),
		writeDraft: (id: string, content: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:writeDraft", id, content),
		removeDraft: (id: string): Promise<void> =>
			ipcRenderer.invoke("projectFs:removeDraft", id),
		onChange: (callback: (tree: FsRoot) => void): (() => void) => {
			const listener = (
				_event: Electron.IpcRendererEvent,
				tree: FsRoot,
			): void => callback(tree);
			ipcRenderer.on("projectFs:changed", listener);
			return () => ipcRenderer.removeListener("projectFs:changed", listener);
		},
	},
	recentProjects: {
		list: (): Promise<RecentProject[]> =>
			ipcRenderer.invoke("recentProjects:list"),
		remove: (path: string): Promise<void> =>
			ipcRenderer.invoke("recentProjects:remove", path),
	},
	exporter: {
		export: (request: ExportRequest): Promise<ExportResult> =>
			ipcRenderer.invoke("exporter:export", request),
		preview: (request: PreviewRequest): Promise<PreviewResult> =>
			ipcRenderer.invoke("exporter:preview", request),
		cancel: (): void => ipcRenderer.send("exporter:cancel"),
		showInFolder: (): void => ipcRenderer.send("exporter:showInFolder"),
		onProgress: (
			callback: (progress: ExportProgress) => void,
		): (() => void) => {
			const listener = (
				_event: Electron.IpcRendererEvent,
				progress: ExportProgress,
			): void => callback(progress);
			ipcRenderer.on("exporter:progress", listener);
			return () => ipcRenderer.removeListener("exporter:progress", listener);
		},
	},
	versions: {
		list: (after: string | null): Promise<VersionPage> =>
			ipcRenderer.invoke("versions:list", after),
		create: (title: string): Promise<CreateVersionResult> =>
			ipcRenderer.invoke("versions:create", title),
		read: (version: string): Promise<VersionContent> =>
			ipcRenderer.invoke("versions:read", version),
		readText: (version: string, path: string): Promise<VersionText> =>
			ipcRenderer.invoke("versions:readText", version, path),
		restore: (request: RestoreVersionRequest): Promise<RestoreVersionResult> =>
			ipcRenderer.invoke("versions:restore", request),
		onOpen: (callback: (view: "create" | "history") => void): (() => void) => {
			const listener = (
				_event: Electron.IpcRendererEvent,
				view: "create" | "history",
			): void => callback(view);
			ipcRenderer.on("versions:open", listener);
			return () => ipcRenderer.removeListener("versions:open", listener);
		},
	},
	updater: {
		getNotice: (): Promise<UpdateNotice | null> =>
			ipcRenderer.invoke("updater:getNotice"),
		restart: (): void => ipcRenderer.send("updater:restart"),
		postpone: (): void => ipcRenderer.send("updater:postpone"),
		openReleasePage: (): void => ipcRenderer.send("updater:openReleasePage"),
		onNotice: (
			callback: (notice: UpdateNotice | null) => void,
		): (() => void) => {
			const listener = (
				_event: Electron.IpcRendererEvent,
				notice: UpdateNotice | null,
			): void => callback(notice);
			ipcRenderer.on("updater:notice", listener);
			return () => ipcRenderer.removeListener("updater:notice", listener);
		},
		getProgress: (): Promise<UpdateProgress | null> =>
			ipcRenderer.invoke("updater:getProgress"),
		onProgress: (
			callback: (progress: UpdateProgress | null) => void,
		): (() => void) => {
			const listener = (
				_event: Electron.IpcRendererEvent,
				progress: UpdateProgress | null,
			): void => callback(progress);
			ipcRenderer.on("updater:progress", listener);
			return () => ipcRenderer.removeListener("updater:progress", listener);
		},
	},
	onExportOpen: (callback: () => void): (() => void) => {
		const listener = (): void => callback();
		ipcRenderer.on("export:open", listener);
		return () => ipcRenderer.removeListener("export:open", listener);
	},
	onPreviewOpen: (callback: () => void): (() => void) => {
		const listener = (): void => callback();
		ipcRenderer.on("preview:open", listener);
		return () => ipcRenderer.removeListener("preview:open", listener);
	},
	notifyUnsaved: (hasUnsaved: boolean): void =>
		ipcRenderer.send("unsaved:changed", hasUnsaved),
	askUnsaved: (): Promise<UnsavedChoice> => ipcRenderer.invoke("unsaved:ask"),
	onWindowCloseRequested: (callback: () => Promise<boolean>): (() => void) => {
		const listener = async (): Promise<void> =>
			ipcRenderer.send("window:closeAnswered", await callback());
		ipcRenderer.on("window:closeRequested", listener);
		return () => ipcRenderer.removeListener("window:closeRequested", listener);
	},
	onSettingsOpen: (callback: () => void): (() => void) => {
		const listener = (): void => callback();
		ipcRenderer.on("settings:open", listener);
		return () => ipcRenderer.removeListener("settings:open", listener);
	},
	notifyRouteChange: (pathname: string, projectPath: string | null): void =>
		ipcRenderer.send("route:changed", pathname, projectPath),
	notifyTextLanguage: (language: string | null): void =>
		ipcRenderer.send("textLanguage:changed", language),
	getTypography: (): Promise<boolean> => ipcRenderer.invoke("typography:get"),
	onTypographyChange: (callback: (enabled: boolean) => void): (() => void) => {
		const listener = (
			_event: Electron.IpcRendererEvent,
			enabled: boolean,
		): void => callback(enabled);
		ipcRenderer.on("typography:changed", listener);
		return () => ipcRenderer.removeListener("typography:changed", listener);
	},
	getTypewriter: (): Promise<boolean> => ipcRenderer.invoke("typewriter:get"),
	setTypewriter: (enabled: boolean): void =>
		ipcRenderer.send("typewriter:set", enabled),
	onTypewriterChange: (callback: (enabled: boolean) => void): (() => void) => {
		const listener = (
			_event: Electron.IpcRendererEvent,
			enabled: boolean,
		): void => callback(enabled);
		ipcRenderer.on("typewriter:changed", listener);
		return () => ipcRenderer.removeListener("typewriter:changed", listener);
	},
	notifyFocusMode: (enabled: boolean): void =>
		ipcRenderer.send("focusMode:changed", enabled),
	onFocusModeToggle: (callback: () => void): (() => void) => {
		const listener = (): void => callback();
		ipcRenderer.on("focusMode:toggle", listener);
		return () => ipcRenderer.removeListener("focusMode:toggle", listener);
	},
	getLocale: (): Promise<Locale> => ipcRenderer.invoke("locale:get"),
	setLocale: (locale: Locale): Promise<void> =>
		ipcRenderer.invoke("locale:set", locale),
	onLocaleChange: (callback: (locale: Locale) => void): (() => void) => {
		const listener = (
			_event: Electron.IpcRendererEvent,
			locale: Locale,
		): void => callback(locale);
		ipcRenderer.on("locale:changed", listener);
		return () => ipcRenderer.removeListener("locale:changed", listener);
	},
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
