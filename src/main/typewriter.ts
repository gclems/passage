import { BrowserWindow, ipcMain } from "electron";

import { readSettings, writeSettings } from "./settings";

// Défilement « machine à écrire » : réglage de l'application, commun à tous les
// projets. Inactif par défaut.
let enabled = false;
const listeners = new Set<() => void>();

export function isTypewriterEnabled(): boolean {
	return enabled;
}

export function setTypewriterEnabled(value: boolean): void {
	enabled = value;
	for (const window of BrowserWindow.getAllWindows()) {
		window.webContents.send("typewriter:changed", value);
	}
	for (const listener of listeners) listener();
	writeSettings({ typewriter: value }).catch(() => undefined);
}

/** Le réglage change aussi depuis la barre d'outils : le menu doit suivre. */
export function onTypewriterChange(listener: () => void): void {
	listeners.add(listener);
}

/** À appeler avant le menu, qui montre ce réglage. */
export async function setupTypewriter(): Promise<void> {
	enabled = (await readSettings()).typewriter === true;
	ipcMain.handle("typewriter:get", () => enabled);
	ipcMain.on("typewriter:set", (_event, value: unknown) =>
		setTypewriterEnabled(value === true),
	);
}
