import { BrowserWindow, ipcMain } from "electron";

import { readSettings, writeSettings } from "./settings";

// Typographie française à la saisie : réglage de l'application, commun à tous
// les projets. Active par défaut.
let enabled = true;

export function isTypographyEnabled(): boolean {
	return enabled;
}

export function setTypographyEnabled(value: boolean): void {
	enabled = value;
	for (const window of BrowserWindow.getAllWindows()) {
		window.webContents.send("typography:changed", value);
	}
	writeSettings({ typography: value }).catch(() => undefined);
}

/** À appeler avant le menu, qui montre ce réglage. */
export async function setupTypography(): Promise<void> {
	enabled = (await readSettings()).typography !== false;
	ipcMain.handle("typography:get", () => enabled);
}
