import { BrowserWindow, ipcMain } from "electron";

import { setFocusMode } from "./window-state";

// Fenêtres mises en plein écran par le mode concentration, et non par l'auteur.
const fullScreenWindows = new WeakSet<BrowserWindow>();

/**
 * Mode concentration, décidé par le renderer : le main met la fenêtre en plein
 * écran, puis la remet comme elle était. Le renderer signale aussi false au
 * chargement de la page, qui peut être rechargée dans ce mode.
 */
export function setupFocusMode(): void {
	ipcMain.on("focusMode:changed", (event, value: unknown) => {
		const window = BrowserWindow.fromWebContents(event.sender);
		if (!window) return;
		const enabled = value === true;
		setFocusMode(window, enabled);
		if (enabled) {
			if (window.isFullScreen()) return;
			fullScreenWindows.add(window);
			window.setFullScreen(true);
		} else if (fullScreenWindows.delete(window)) {
			// Sans tester isFullScreen : encore faux pendant l'animation de macOS.
			window.setFullScreen(false);
		}
	});
}
