import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Un faux Electron qui ferme ses fenêtres comme le vrai : before-quit, puis
// « close » sur chaque fenêtre, et will-quit seulement si toutes se sont fermées.
const electron = await vi.hoisted(async () => {
	const { EventEmitter } = await import("node:events");
	type Handler = (...args: unknown[]) => unknown;

	const windows: FakeWindow[] = [];
	let nextId = 1;

	class FakeWindow extends EventEmitter {
		webContents = Object.assign(new EventEmitter(), {
			id: nextId++,
			send: vi.fn(),
		});
		constructor() {
			super();
			windows.push(this);
			app.emit("browser-window-created", {}, this);
		}
		static getAllWindows = () => [...windows];
		static fromWebContents = (contents: unknown) =>
			windows.find((window) => window.webContents === contents) ?? null;
		isMinimized = () => false;
		isDestroyed = () => !windows.includes(this);
		focus = () => undefined;
		close(): void {
			let isPrevented = false;
			this.emit("close", {
				preventDefault: () => {
					isPrevented = true;
				},
			});
			if (isPrevented) return;
			windows.splice(windows.indexOf(this), 1);
			this.emit("closed");
			if (windows.length === 0 && !app.isQuitting) app.quit();
		}
	}

	const app = Object.assign(new EventEmitter(), {
		isPackaged: true,
		isQuitting: false,
		getVersion: () => "1.0.0",
		releaseSingleInstanceLock: vi.fn(),
		quit(): void {
			if (app.isQuitting) return;
			app.isQuitting = true;
			app.emit("before-quit");
			for (const window of [...windows]) window.close();
			if (windows.length === 0) app.emit("will-quit");
			else app.isQuitting = false;
		},
	});

	const handlers = new Map<string, Handler>();
	return {
		app,
		windows,
		handlers,
		ipcEvents: new EventEmitter(),
		BrowserWindow: FakeWindow,
		showMessageBox: vi.fn(),
	};
});
vi.mock("electron", () => ({
	app: electron.app,
	BrowserWindow: electron.BrowserWindow,
	dialog: { showMessageBox: electron.showMessageBox },
	ipcMain: {
		on: (channel: string, listener: () => void) =>
			electron.ipcEvents.on(channel, listener),
		handle: (channel: string, handler: () => unknown) =>
			electron.handlers.set(channel, handler),
	},
	shell: { openExternal: async () => undefined },
}));

const autoUpdater = vi.hoisted(() => ({
	autoDownload: true,
	autoInstallOnAppQuit: true,
	forceDevUpdateConfig: false,
	checkForUpdates: vi.fn(),
	downloadUpdate: vi.fn(),
	quitAndInstall: vi.fn(),
}));
vi.mock("electron-updater", () => ({ autoUpdater }));
vi.mock("./locale", () => ({ i18n: { t: (key: string) => key } }));

const { platform } = process;
const setPlatform = (value: string) =>
	Object.defineProperty(process, "platform", { value });

type Window = InstanceType<typeof electron.BrowserWindow>;

const openWindow = ({ unsaved = false } = {}): Window => {
	const window = new electron.BrowserWindow();
	electron.ipcEvents.emit(
		"unsaved:changed",
		{ sender: window.webContents },
		unsaved,
	);
	return window;
};
/** Réponse du renderer : true s'il a enregistré ou abandonné le texte. */
const answerClose = (window: Window, confirmed: boolean) =>
	electron.ipcEvents.emit(
		"window:closeAnswered",
		{ sender: window.webContents },
		confirmed,
	);
const clickRestart = () => electron.ipcEvents.emit("updater:restart");

/** Démarre l'app, sans fenêtre. */
async function start() {
	const { setupUnsavedChanges } = await import("./unsaved-changes");
	const updater = await import("./updater");
	setupUnsavedChanges();
	updater.setupUpdater();
	return updater;
}
/** Laisse la première recherche trouver et télécharger la version 2.0.0. */
const findUpdate = () => vi.advanceTimersByTimeAsync(10_000);

beforeEach(() => {
	vi.useFakeTimers();
	vi.resetModules();
	vi.clearAllMocks();
	setPlatform("win32");
	electron.app.removeAllListeners();
	electron.ipcEvents.removeAllListeners();
	electron.windows.length = 0;
	electron.app.isPackaged = true;
	electron.app.isQuitting = false;
	electron.showMessageBox.mockResolvedValue({ response: 1 });
	autoUpdater.checkForUpdates.mockResolvedValue({
		isUpdateAvailable: true,
		updateInfo: { version: "2.0.0" },
	});
	autoUpdater.downloadUpdate.mockResolvedValue([import.meta.filename]);
	vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	setPlatform(platform);
});

it("prévient les fenêtres, et garde l'avis pour les suivantes", async () => {
	await start();
	const window = openWindow();
	await findUpdate();
	const notice = { version: "2.0.0", action: "restart" };
	expect(window.webContents.send).toHaveBeenCalledWith(
		"updater:notice",
		notice,
	);
	expect(electron.handlers.get("updater:getNotice")?.()).toEqual(notice);
	// electron-updater ne doit rien installer de lui-même.
	expect(autoUpdater.autoInstallOnAppQuit).toBe(false);
	expect(autoUpdater.autoDownload).toBe(false);
});

it("ne cherche rien hors d'une app empaquetée", async () => {
	electron.app.isPackaged = false;
	const { checkForUpdates } = await start();
	await findUpdate();
	await checkForUpdates();
	expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
});

it("n'installe qu'après la fermeture de toutes les fenêtres", async () => {
	await start();
	const saved = openWindow();
	const first = openWindow({ unsaved: true });
	const second = openWindow({ unsaved: true });
	await findUpdate();

	clickRestart();
	expect(saved.isDestroyed()).toBe(true);
	answerClose(first, true);
	expect(first.isDestroyed()).toBe(true);
	expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();

	answerClose(second, true);
	expect(electron.windows).toHaveLength(0);
	expect(autoUpdater.quitAndInstall).toHaveBeenCalledExactlyOnceWith(
		true,
		true,
	);
	// Sinon la version relancée se prendrait pour une seconde instance.
	expect(electron.app.releaseSingleInstanceLock).toHaveBeenCalledBefore(
		autoUpdater.quitAndInstall,
	);
});

it("n'installe rien si une fermeture est annulée, et ne relance pas ensuite", async () => {
	await start();
	const first = openWindow({ unsaved: true });
	const second = openWindow({ unsaved: true });
	await findUpdate();

	clickRestart();
	answerClose(first, false);
	answerClose(second, true);
	expect(first.isDestroyed()).toBe(false);
	expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();

	// Plus tard, l'auteur ferme simplement la fenêtre.
	first.close();
	answerClose(first, true);
	expect(autoUpdater.quitAndInstall).toHaveBeenCalledExactlyOnceWith(
		true,
		false,
	);
});

it("oublie le redémarrage si une fenêtre plante avant de répondre", async () => {
	await start();
	const window = openWindow({ unsaved: true });
	await findUpdate();
	clickRestart();
	window.webContents.emit("render-process-gone");
	expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
	window.close();
	expect(autoUpdater.quitAndInstall).toHaveBeenCalledExactlyOnceWith(
		true,
		false,
	);
});

it("ne remplace pas l'app par un fichier disparu", async () => {
	autoUpdater.downloadUpdate.mockResolvedValue([join(tmpdir(), "absent.exe")]);
	await start();
	openWindow();
	await findUpdate();
	electron.app.quit();
	expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
});

it("répond toujours à une recherche demandée", async () => {
	const messages = () =>
		electron.showMessageBox.mock.calls.map((args) => args.at(-1).message);
	autoUpdater.checkForUpdates.mockRejectedValue(new Error("hors ligne"));
	const { checkForUpdates } = await start();
	await findUpdate();
	// La recherche automatique a échoué en silence.
	expect(messages()).toEqual([]);
	await checkForUpdates();
	expect(messages()).toEqual(["update.failed"]);

	autoUpdater.checkForUpdates.mockResolvedValue({
		isUpdateAvailable: false,
		updateInfo: { version: "1.0.0" },
	});
	await checkForUpdates();
	expect(messages().at(-1)).toBe("update.upToDate");

	autoUpdater.checkForUpdates.mockResolvedValue({
		isUpdateAvailable: true,
		updateInfo: { version: "2.0.0" },
	});
	autoUpdater.downloadUpdate.mockRejectedValueOnce(new Error("coupure"));
	await checkForUpdates();
	expect(messages().slice(-2)).toEqual(["update.downloading", "update.failed"]);

	await checkForUpdates();
	await checkForUpdates();
	expect(messages().slice(-2)).toEqual(["update.downloading", "update.ready"]);
	expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
});

it("sait quels formats peuvent se remplacer eux-mêmes", async () => {
	const { canSelfInstall } = await import("./updater");
	expect(canSelfInstall()).toBe(true);
	setPlatform("darwin");
	expect(canSelfInstall()).toBe(false);
	setPlatform("linux");
	vi.stubEnv("APPIMAGE", undefined);
	expect(canSelfInstall()).toBe(false);
	vi.stubEnv("APPIMAGE", join(tmpdir(), "passage.AppImage"));
	expect(canSelfInstall()).toBe(true);
	vi.stubEnv("APPIMAGE", join(tmpdir(), "absent", "passage.AppImage"));
	expect(canSelfInstall()).toBe(false);
});

it("signale sans télécharger quand l'app ne peut pas se remplacer", async () => {
	setPlatform("darwin");
	await start();
	const window = openWindow();
	await findUpdate();
	expect(window.webContents.send).toHaveBeenCalledWith("updater:notice", {
		version: "2.0.0",
		action: "download",
	});
	expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();
	electron.app.quit();
	expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
});
