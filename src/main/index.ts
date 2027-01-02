import { join } from "node:path";

import { electronApp, is, optimizer } from "@electron-toolkit/utils";
import { app, BrowserWindow, ipcMain, shell } from "electron";

import icon from "../../resources/icon.png?asset";
import { setupContextMenu } from "./context-menu";
import { setupExporter } from "./export";
import { setupFocusMode } from "./focus-mode";
import { setupLocale } from "./locale";
import { setupMenu } from "./menu";
import { setupProjectOpening, startProjectOpening } from "./open-project";
import { setupProjectIpc } from "./project";
import { setupProjectFsIpc } from "./project-fs";
import { setupRecentProjectsIpc } from "./recent-projects";
import { setupSpellChecker } from "./spell-checker";
import { setupTypewriter } from "./typewriter";
import { setupTypography } from "./typography";
import { setupUnsavedChanges } from "./unsaved-changes";
import { setupUpdater } from "./updater";
import { setupVersions } from "./versions";
import { setupWindowState } from "./window-state";

function createWindow(): BrowserWindow {
	// Create the browser window.
	const mainWindow = new BrowserWindow({
		width: 1280,
		height: 728,
		show: false,
		autoHideMenuBar: true,
		...(process.platform === "linux" ? { icon } : {}),
		webPreferences: {
			preload: join(__dirname, "../preload/index.js"),
			sandbox: false,
		},
	});

	mainWindow.on("ready-to-show", () => {
		mainWindow.show();
	});

	mainWindow.webContents.setWindowOpenHandler((details) => {
		shell.openExternal(details.url);
		return { action: "deny" };
	});

	// HMR for renderer base on electron-vite cli.
	// Load the remote URL for development or the local html file for production.
	if (is.dev && process.env.ELECTRON_RENDERER_URL) {
		mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
	} else {
		mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
	}

	return mainWindow;
}

// Avant whenReady : l'OS peut transmettre un fichier de projet dès le lancement.
const isPrimaryInstance = setupProjectOpening();

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
	if (!isPrimaryInstance) return;

	// Set app user model id for windows
	electronApp.setAppUserModelId("com.passage");

	// Default open or close DevTools by F12 in development
	// and ignore CommandOrControl + R in production.
	// see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
	app.on("browser-window-created", (_, window) => {
		optimizer.watchWindowShortcuts(window);
	});

	// IPC test
	ipcMain.on("ping", () => console.log("pong"));

	// Avant le menu et la fenêtre : tous deux ont besoin de la langue.
	await setupLocale();
	await setupTypography();
	await setupTypewriter();
	setupWindowState();
	setupFocusMode();
	setupSpellChecker();
	setupContextMenu();
	setupUnsavedChanges();
	setupMenu();
	setupProjectIpc();
	setupProjectFsIpc();
	setupRecentProjectsIpc();
	setupExporter();
	setupVersions();
	setupUpdater();
	startProjectOpening(createWindow);

	app.on("activate", () => {
		// On macOS it's common to re-create a window in the app when the
		// dock icon is clicked and there are no other windows open.
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		app.quit();
	}
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
