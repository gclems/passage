import { app, BrowserWindow, dialog, ipcMain } from "electron";

import type { UnsavedChoice } from "../preload/unsaved-changes";
import { i18n } from "./locale";

// Le contenu modifié ne vit que dans le renderer : le main retient seulement
// quelles fenêtres en ont, pour retenir leur fermeture. Indexé par l'id des
// webContents.
const unsaved = new Set<number>();

// Fenêtres dont le renderer demande à l'utilisateur quoi faire.
const asking = new Set<number>();

// Une fermeture retenue annule aussi la sortie de l'app : à reprendre ensuite.
let quitting = false;

const quitCancelledListeners = new Set<() => void>();

/** Appelé quand une fenêtre reste ouverte alors qu'on lui demandait de se fermer. */
export function onQuitCancelled(listener: () => void): void {
	quitCancelledListeners.add(listener);
}

function cancelQuit(): void {
	quitting = false;
	for (const listener of quitCancelledListeners) listener();
}

async function askUnsaved(window: BrowserWindow): Promise<UnsavedChoice> {
	const { response } = await dialog.showMessageBox(window, {
		type: "warning",
		message: i18n.t("dialog.unsaved.message"),
		detail: i18n.t("dialog.unsaved.detail"),
		buttons: [
			i18n.t("dialog.unsaved.save"),
			i18n.t("dialog.unsaved.discard"),
			i18n.t("common.cancel"),
		],
		defaultId: 0,
		cancelId: 2,
		noLink: true,
	});
	return (["save", "discard", "cancel"] as const)[response] ?? "cancel";
}

function guardWindow(window: BrowserWindow): void {
	const { webContents } = window;
	const { id } = webContents;

	window.on("close", (event) => {
		if (!unsaved.has(id)) return;
		event.preventDefault();
		if (asking.has(id)) return;
		asking.add(id);
		focusWindow(window);
		webContents.send("window:closeRequested");
	});

	const forget = (): void => {
		unsaved.delete(id);
		asking.delete(id);
	};
	window.on("closed", forget);
	// Renderer planté : plus rien à enregistrer, ni personne pour répondre.
	webContents.on("render-process-gone", () => {
		if (asking.has(id)) cancelQuit();
		forget();
	});
}

function focusWindow(window: BrowserWindow): void {
	if (window.isMinimized()) window.restore();
	window.focus();
}

/** Retient la fermeture des fenêtres qui ont des modifications non enregistrées. */
export function setupUnsavedChanges(): void {
	app.on("before-quit", () => {
		quitting = true;
	});
	app.on("browser-window-created", (_event, window) => guardWindow(window));

	ipcMain.on("unsaved:changed", (event, hasUnsaved: boolean) => {
		if (hasUnsaved) unsaved.add(event.sender.id);
		else unsaved.delete(event.sender.id);
	});

	ipcMain.handle("unsaved:ask", (event): Promise<UnsavedChoice> | "cancel" => {
		const window = BrowserWindow.fromWebContents(event.sender);
		return window ? askUnsaved(window) : "cancel";
	});

	ipcMain.on("window:closeAnswered", (event, confirmed: boolean) => {
		const { id } = event.sender;
		if (!asking.delete(id)) return;
		if (!confirmed) {
			cancelQuit();
			return;
		}
		unsaved.delete(id);
		BrowserWindow.fromWebContents(event.sender)?.close();
		if (quitting) app.quit();
	});
}
