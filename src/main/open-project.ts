import { resolve } from "node:path";

import { isProjectFile, PROJECT_EXTENSION } from "@shared/project";
import { app, BrowserWindow, dialog, ipcMain } from "electron";

import { i18n } from "./locale";
import {
	findProjectWindow,
	getProjectPath,
	reserveWindow,
} from "./window-state";

// Fichiers transmis par l'OS avant la création de la première fenêtre
// (lancement de l'app par double-clic, éventuellement sur plusieurs fichiers).
const launchPaths: string[] = [];

// Projet à ouvrir par une fenêtre dont le renderer n'est pas encore chargé :
// il le réclame une fois monté (project:takePending).
const pendingPaths = new Map<number, string>();

// Renderers prêts à recevoir "project:open" (ils ont réclamé leur projet en attente).
const readyContents = new Set<number>();

// Défini par startProjectOpening : tant qu'il est null, les fichiers reçus
// attendent la première fenêtre.
let createWindow: (() => BrowserWindow) | null = null;

function focus(window: BrowserWindow): void {
	if (window.isMinimized()) window.restore();
	window.focus();
}

/**
 * Ouvre un projet à partir de son fichier d'entrée (.passage) : dans la
 * fenêtre où il est déjà ouvert, sinon dans une fenêtre sans projet (la
 * fenêtre active en priorité), sinon dans une nouvelle fenêtre.
 */
export function openProjectFile(path: string): void {
	app.addRecentDocument(path);

	if (!createWindow) {
		launchPaths.push(path);
		return;
	}

	const existing = findProjectWindow(path);
	if (existing) {
		focus(existing);
		return;
	}

	const focused = BrowserWindow.getFocusedWindow();
	const window =
		[focused, ...BrowserWindow.getAllWindows()].find(
			(candidate) => candidate && getProjectPath(candidate) === null,
		) ?? createWindow();

	// Réservée tout de suite : une autre ouverture ne doit pas la reprendre
	// avant que le renderer n'ait navigué.
	reserveWindow(window, path);

	if (readyContents.has(window.webContents.id)) {
		window.webContents.send("project:open", path);
	} else {
		pendingPaths.set(window.webContents.id, path);
	}
	focus(window);
}

/** Ouvre le sélecteur de fichier de projet, renvoie null si annulé. */
export async function pickProjectFile(
	window: BrowserWindow,
): Promise<string | null> {
	const result = await dialog.showOpenDialog(window, {
		properties: ["openFile"],
		filters: [
			{ name: i18n.t("dialog.projectFiles"), extensions: [PROJECT_EXTENSION] },
		],
	});
	if (result.canceled || result.filePaths.length === 0) return null;
	return result.filePaths[0];
}

// Windows et Linux passent le fichier double-cliqué en argument de la commande.
function projectFileFromArgv(
	argv: string[],
	workingDirectory = process.cwd(),
): string | null {
	const arg = argv.slice(1).find(isProjectFile);
	return arg ? resolve(workingDirectory, arg) : null;
}

/**
 * À appeler avant `app.whenReady()` : sur macOS, l'OS transmet le fichier
 * (open-file) avant que l'app ne soit prête. Renvoie false si une autre
 * instance tourne déjà : elle reçoit le fichier et celle-ci doit s'arrêter.
 */
export function setupProjectOpening(): boolean {
	if (!app.requestSingleInstanceLock()) {
		app.quit();
		return false;
	}

	const launchPath = projectFileFromArgv(process.argv);
	if (launchPath) launchPaths.push(launchPath);

	// macOS : double-clic dans le Finder, glisser sur l'icône du Dock, menu
	// « Ouvrir l'élément récent ».
	app.on("open-file", (event, path) => {
		event.preventDefault();
		openProjectFile(path);
	});

	// Windows/Linux : un double-clic alors que l'app tourne lance une seconde
	// instance, qui s'arrête aussitôt et nous transmet ses arguments.
	app.on("second-instance", (_event, argv, workingDirectory) => {
		const path = projectFileFromArgv(argv, workingDirectory);
		if (path) {
			openProjectFile(path);
			return;
		}
		const window =
			BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
		if (window) focus(window);
	});

	ipcMain.handle("project:takePending", (event) => {
		const window = BrowserWindow.fromWebContents(event.sender);
		if (!window) return null;
		const { id } = event.sender;
		if (!readyContents.has(id)) {
			readyContents.add(id);
			event.sender.once("destroyed", () => readyContents.delete(id));
		}

		let path = pendingPaths.get(id) ?? null;
		pendingPaths.delete(id);

		// Première fenêtre : elle prend le premier fichier reçu au lancement,
		// les suivants ouvrent chacun leur fenêtre.
		if (!path && getProjectPath(window) === null && launchPaths.length > 0) {
			path = launchPaths.shift() ?? null;
			if (path) reserveWindow(window, path);
			for (const other of launchPaths.splice(0)) openProjectFile(other);
		}
		return path;
	});

	ipcMain.handle("project:pick", async (event) => {
		const window = BrowserWindow.fromWebContents(event.sender);
		const path = window ? await pickProjectFile(window) : null;
		if (path) app.addRecentDocument(path);
		return path;
	});

	return true;
}

/**
 * Crée la première fenêtre, qui ouvrira le premier fichier reçu au lancement.
 * Les fichiers reçus ensuite sont ouverts au fil de l'eau.
 */
export function startProjectOpening(windowFactory: () => BrowserWindow): void {
	createWindow = windowFactory;
	createWindow();
}
