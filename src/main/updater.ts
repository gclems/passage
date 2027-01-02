import { accessSync, constants, existsSync } from "node:fs";
import { dirname } from "node:path";

import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { autoUpdater } from "electron-updater";

import type { UpdateNotice, UpdateProgress } from "../preload/updater";
import { i18n } from "./locale";
import { onQuitCancelled } from "./unsaved-changes";
import {
	createUpdateFlow,
	type UpdateFlow,
	type UpdateResult,
	type UpdateSource,
} from "./update-flow";

const RELEASE_PAGE = "https://github.com/gclems/passage/releases/latest";

// Laisse l'app s'ouvrir avant la première recherche.
const FIRST_CHECK_DELAY_MS = 10_000;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

// Reste null hors d'une app empaquetée.
let flow: UpdateFlow | null = null;

// Une recherche demandée depuis le menu n'a pas encore reçu sa réponse.
let isAnswering = false;

function isWritable(path: string): boolean {
	try {
		accessSync(path, constants.W_OK);
		return true;
	} catch {
		return false;
	}
}

/**
 * L'app peut se remplacer elle-même : installateur Windows, ou AppImage dans un
 * dossier accessible. macOS refuse de remplacer une app non signée ; deb et snap
 * dépendent du système.
 */
export function canSelfInstall(): boolean {
	if (process.platform === "win32") return true;
	const { APPIMAGE } = process.env;
	return (
		process.platform === "linux" &&
		APPIMAGE !== undefined &&
		isWritable(dirname(APPIMAGE))
	);
}

function createSource(canInstall: boolean): UpdateSource {
	// Le téléchargement et l'installation sont déclenchés par update-flow. Laissés
	// à electron-updater, l'installateur pourrait démarrer avant que les fenêtres
	// modifiées n'aient accepté de se fermer, ou être lancé deux fois.
	autoUpdater.autoDownload = false;
	autoUpdater.autoInstallOnAppQuit = false;
	// Sans cela, hors AppImage, la recherche ne répond rien sous Linux. L'adresse
	// reste celle de l'app empaquetée.
	autoUpdater.forceDevUpdateConfig = !canInstall;

	let files: string[] = [];
	return {
		check: async () => {
			const result = await autoUpdater.checkForUpdates();
			if (!result) throw new Error("Recherche de mise à jour indisponible");
			return result.isUpdateAvailable ? result.updateInfo.version : null;
		},
		download: async () => {
			files = await autoUpdater.downloadUpdate();
		},
		install: (restart) => {
			// Une AppImage est supprimée avant d'être remplacée : si le fichier
			// téléchargé a disparu, il ne resterait rien.
			if (files.length === 0 || !files.every((file) => existsSync(file))) {
				console.error("Mise à jour téléchargée introuvable");
				return;
			}
			// La nouvelle version peut démarrer avant la fin de ce processus : elle se
			// prendrait pour une seconde instance et s'arrêterait.
			app.releaseSingleInstanceLock();
			autoUpdater.quitAndInstall(true, restart);
		},
	};
}

function broadcast(
	channel: "updater:notice" | "updater:progress",
	value: UpdateNotice | UpdateProgress | null,
): void {
	for (const window of BrowserWindow.getAllWindows()) {
		window.webContents.send(channel, value);
	}
}

async function showMessage(
	window: BrowserWindow | undefined,
	options: Electron.MessageBoxOptions,
): Promise<number> {
	// Sans fenêtre (possible sur macOS) ou si elle s'est fermée entre-temps.
	const { response } =
		window && !window.isDestroyed()
			? await dialog.showMessageBox(window, options)
			: await dialog.showMessageBox(options);
	return response;
}

async function showResult(
	window: BrowserWindow | undefined,
	result: UpdateResult,
): Promise<void> {
	switch (result.status) {
		case "upToDate":
			await showMessage(window, {
				type: "info",
				message: i18n.t("update.upToDate"),
				detail: i18n.t("update.currentVersion", { version: app.getVersion() }),
			});
			return;
		case "downloading":
			await showMessage(window, {
				type: "info",
				message: i18n.t("update.downloading", { version: result.version }),
				detail: i18n.t("update.downloadingDetail"),
			});
			return;
		case "failed":
			await showMessage(window, {
				type: "warning",
				message: i18n.t("update.failed"),
				detail: i18n.t("update.failedDetail"),
			});
			return;
		case "ready":
		case "available": {
			const isReady = result.status === "ready";
			const response = await showMessage(window, {
				type: "info",
				message: i18n.t(isReady ? "update.ready" : "update.available", {
					version: result.version,
				}),
				detail: i18n.t(
					isReady ? "update.readyDetail" : "update.availableDetail",
				),
				buttons: [
					i18n.t(isReady ? "update.restart" : "update.openPage"),
					i18n.t("update.later"),
				],
				// L'auteur a pu se remettre à écrire : Entrée ne doit pas redémarrer.
				defaultId: 1,
				cancelId: 1,
				noLink: true,
			});
			if (response !== 0) return;
			if (isReady) flow?.restart();
			else openReleasePage();
		}
	}
}

function openReleasePage(): void {
	shell.openExternal(RELEASE_PAGE).catch((error) => console.error(error));
}

/** Recherche demandée par l'auteur : donne toujours un retour. */
export async function checkForUpdates(window?: BrowserWindow): Promise<void> {
	if (!flow || isAnswering) return;
	isAnswering = true;
	let result: UpdateResult;
	try {
		result = await flow.check();
		await showResult(window, result);
	} finally {
		isAnswering = false;
	}
	if (result.status === "downloading" && !(await result.finished)) {
		await showResult(window, { status: "failed" });
	}
}

export function setupUpdater(): void {
	ipcMain.handle("updater:getNotice", () => flow?.getNotice() ?? null);
	ipcMain.handle("updater:getProgress", () => flow?.getProgress() ?? null);
	ipcMain.on("updater:restart", () => flow?.restart());
	ipcMain.on("updater:postpone", () => flow?.postpone());
	ipcMain.on("updater:openReleasePage", openReleasePage);

	if (!app.isPackaged) return;

	const canInstall = canSelfInstall();
	const current = createUpdateFlow({
		source: createSource(canInstall),
		canInstall,
		quit: () => app.quit(),
		onNotice: (notice) => broadcast("updater:notice", notice),
		onProgress: (progress) => broadcast("updater:progress", progress),
	});
	flow = current;

	onQuitCancelled(current.quitCancelled);
	// will-quit n'arrive qu'une fois toutes les fenêtres fermées, à la différence
	// de before-quit.
	app.on("will-quit", current.installOnQuit);

	setTimeout(current.check, FIRST_CHECK_DELAY_MS);
	setInterval(current.check, CHECK_INTERVAL_MS);
}
