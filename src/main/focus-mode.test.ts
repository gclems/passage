import { beforeEach, expect, it, vi } from "vitest";

const electron = vi.hoisted(() => {
	let nextId = 1;
	return {
		listeners: new Map<string, (event: unknown, value: unknown) => void>(),
		createWindow: (fullScreen = false) => ({
			webContents: { id: nextId++ },
			once: () => undefined,
			fullScreen,
			isFullScreen() {
				return this.fullScreen;
			},
			setFullScreen(value: boolean) {
				this.fullScreen = value;
			},
		}),
	};
});

vi.mock("electron", () => ({
	app: { on: () => undefined },
	BrowserWindow: { fromWebContents: (sender: unknown) => sender },
	ipcMain: {
		on: (channel: string, listener: () => void) =>
			electron.listeners.set(channel, listener),
	},
}));

import type { BrowserWindow } from "electron";

import { setupFocusMode } from "./focus-mode";
import { isFocusMode } from "./window-state";

beforeEach(() => setupFocusMode());

function notify(window: unknown, enabled: unknown): void {
	electron.listeners.get("focusMode:changed")?.({ sender: window }, enabled);
}

it("met en plein écran, puis en sort", () => {
	const window = electron.createWindow();
	notify(window, true);
	expect(window.fullScreen).toBe(true);
	expect(isFocusMode(window as unknown as BrowserWindow)).toBe(true);
	notify(window, false);
	expect(window.fullScreen).toBe(false);
	expect(isFocusMode(window as unknown as BrowserWindow)).toBe(false);
});

it("garde le plein écran demandé par l'auteur", () => {
	const window = electron.createWindow(true);
	notify(window, true);
	notify(window, false);
	expect(window.fullScreen).toBe(true);
});

it("ne touche pas à la fenêtre qui n'était pas dans ce mode", () => {
	const focused = electron.createWindow();
	const other = electron.createWindow(true);
	notify(focused, true);
	notify(other, false);
	expect(other.fullScreen).toBe(true);
	expect(focused.fullScreen).toBe(true);
});
