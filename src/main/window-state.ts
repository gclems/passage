import { resolve } from "node:path";

import { normalizeLanguage } from "@shared/language";
import { app, BrowserWindow, ipcMain } from "electron";

type WindowState = {
	/** Page courante signalée par le renderer. */
	pathname: string;
	/** Fichier d'entrée du projet ouvert, signalé par le renderer. */
	projectPath: string | null;
	/**
	 * Projet envoyé par le main, que le renderer n'a pas encore ouvert. Il
	 * survit aux navigations signalées entre-temps (ex : arrivée sur l'accueil
	 * au chargement), jusqu'à ce que le renderer signale un projet.
	 */
	reservedPath: string | null;
	/** Langue du texte du projet ouvert, signalée par le renderer. */
	textLanguage: string | null;
	/** Mode concentration, signalé par le renderer. */
	focusMode: boolean;
};

// Indexé par l'id des webContents : le renderer signale ses navigations, le
// main réserve une fenêtre dès qu'il lui envoie un projet à ouvrir.
const states = new Map<number, WindowState>();
const listeners = new Set<() => void>();

function notify(): void {
	for (const listener of listeners) listener();
}

function stateOf(window: BrowserWindow): WindowState {
	let state = states.get(window.webContents.id);
	if (!state) {
		state = {
			pathname: "/",
			projectPath: null,
			reservedPath: null,
			textLanguage: null,
			focusMode: false,
		};
		states.set(window.webContents.id, state);
		const id = window.webContents.id;
		window.once("closed", () => {
			states.delete(id);
			notify();
		});
	}
	return state;
}

export function getPathname(window: BrowserWindow): string {
	return stateOf(window).pathname;
}

/** Langue du texte du projet ouvert, null hors projet ou avant sa lecture. */
export function getTextLanguage(window: BrowserWindow): string | null {
	return stateOf(window).textLanguage;
}

export function isFocusMode(window: BrowserWindow): boolean {
	return stateOf(window).focusMode;
}

export function setFocusMode(window: BrowserWindow, enabled: boolean): void {
	stateOf(window).focusMode = enabled;
	notify();
}

/** Projet ouvert ou en cours d'ouverture dans la fenêtre, null sinon. */
export function getProjectPath(window: BrowserWindow): string | null {
	const state = stateOf(window);
	return state.projectPath ?? state.reservedPath;
}

/** Réserve la fenêtre pour un projet, sans attendre que le renderer y navigue. */
export function reserveWindow(window: BrowserWindow, path: string): void {
	stateOf(window).reservedPath = resolve(path);
}

/** Fenêtre où ce projet est déjà ouvert, s'il y en a une. */
export function findProjectWindow(path: string): BrowserWindow | null {
	const target = resolve(path);
	return (
		BrowserWindow.getAllWindows().find(
			(window) => getProjectPath(window) === target,
		) ?? null
	);
}

/**
 * Appelé à chaque changement de page, de langue du texte, de mode concentration
 * ou de fenêtre active.
 */
export function onWindowStateChange(listener: () => void): void {
	listeners.add(listener);
}

export function setupWindowState(): void {
	ipcMain.on(
		"route:changed",
		(event, pathname: string, projectPath: string | null) => {
			const window = BrowserWindow.fromWebContents(event.sender);
			if (!window) return;
			const state = stateOf(window);
			state.pathname = pathname;
			state.projectPath = projectPath ? resolve(projectPath) : null;
			if (state.projectPath) state.reservedPath = null;
			notify();
		},
	);

	ipcMain.on("textLanguage:changed", (event, language: unknown) => {
		const window = BrowserWindow.fromWebContents(event.sender);
		if (!window) return;
		stateOf(window).textLanguage = normalizeLanguage(language);
		notify();
	});

	// Le menu est commun à toutes les fenêtres : il suit la fenêtre active.
	app.on("browser-window-focus", notify);
}
