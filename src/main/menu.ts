import { LOCALE_NAMES, LOCALES } from "@shared/i18n";
import { languageName, TEXT_LANGUAGES } from "@shared/language";
import {
	app,
	BrowserWindow,
	dialog,
	ipcMain,
	Menu,
	type MenuItemConstructorOptions,
} from "electron";

import { getLocale, i18n, onLocaleChange, setLocale } from "./locale";
import { openProjectFile, pickProjectFile } from "./open-project";
import { writeProjectLanguage } from "./project-fs";
import {
	isTypewriterEnabled,
	onTypewriterChange,
	setTypewriterEnabled,
} from "./typewriter";
import { isTypographyEnabled, setTypographyEnabled } from "./typography";
import { checkForUpdates } from "./updater";
import {
	getPathname,
	getTextLanguage,
	isFocusMode,
	onWindowStateChange,
} from "./window-state";

async function pickDirectory(window: BrowserWindow): Promise<string | null> {
	const result = await dialog.showOpenDialog(window, {
		properties: ["openDirectory", "createDirectory"],
	});
	if (result.canceled || result.filePaths.length === 0) return null;
	return result.filePaths[0];
}

async function openProject(window: BrowserWindow): Promise<void> {
	const path = await pickProjectFile(window);
	if (path) openProjectFile(path);
}

async function changeTextLanguage(
	window: BrowserWindow,
	language: string,
): Promise<void> {
	try {
		await writeProjectLanguage(window.webContents, language);
	} catch (error) {
		console.error(error);
		// La case cochée par le clic ne correspond à rien dans le fichier.
		buildMenu();
		if (window.isDestroyed()) return;
		await dialog.showMessageBox(window, {
			type: "error",
			message: i18n.t("dialog.textLanguageFailed.message"),
			detail: i18n.t("dialog.textLanguageFailed.detail"),
		});
	}
}

/** Langues du texte proposées, avec celle du projet si elle n'y est pas. */
function textLanguageItems(
	current: string | null,
): MenuItemConstructorOptions[] {
	const languages =
		current === null || TEXT_LANGUAGES.includes(current)
			? TEXT_LANGUAGES
			: [current, ...TEXT_LANGUAGES];
	return languages.map((language) => ({
		label: languageName(language, getLocale()),
		type: "radio",
		checked: language === current,
		click: (_item, window) => {
			if (window instanceof BrowserWindow) changeTextLanguage(window, language);
		},
	}));
}

// Reconstruit à chaque changement de page, de langue du texte, de mode
// concentration, de fenêtre active ou de langue.
function buildMenu(): void {
	const isMac = process.platform === "darwin";
	const focused = BrowserWindow.getFocusedWindow();
	const inProject = focused
		? getPathname(focused).startsWith("/project")
		: false;
	const textLanguage = focused && inProject ? getTextLanguage(focused) : null;

	const settingsItem: MenuItemConstructorOptions = {
		label: i18n.t("menu.settings"),
		accelerator: "CmdOrCtrl+,",
		click: (_item, window) => {
			if (window instanceof BrowserWindow)
				window.webContents.send("settings:open");
		},
	};

	const updateItem: MenuItemConstructorOptions = {
		label: i18n.t("menu.checkForUpdates"),
		// Une app lancée depuis ses sources n'a pas de mise à jour.
		enabled: app.isPackaged,
		click: (_item, window) => {
			checkForUpdates(window instanceof BrowserWindow ? window : undefined);
		},
	};

	// setApplicationMenu remplace tout le menu par défaut : on garde les rôles
	// natifs (édition, affichage, fenêtre) pour conserver copier/coller, etc.
	// Leurs libellés sont traduits par l'OS, selon la langue du système.
	const template: MenuItemConstructorOptions[] = [
		// Sur macOS, les paramètres vont dans le menu de l'app : on reconstruit
		// l'équivalent du rôle "appMenu" pour pouvoir les y insérer.
		...(isMac
			? [
					{
						role: "appMenu",
						submenu: [
							{ role: "about" },
							updateItem,
							{ type: "separator" },
							settingsItem,
							{ type: "separator" },
							{ role: "services" },
							{ type: "separator" },
							{ role: "hide" },
							{ role: "hideOthers" },
							{ role: "unhide" },
							{ type: "separator" },
							{ role: "quit" },
						],
					} satisfies MenuItemConstructorOptions,
				]
			: []),
		{
			label: i18n.t("menu.file"),
			submenu: [
				{
					label: i18n.t("menu.openProject"),
					accelerator: "CmdOrCtrl+O",
					// Depuis un projet, l'ouverture se fait dans une nouvelle fenêtre.
					click: (_item, window) => {
						if (window instanceof BrowserWindow) openProject(window);
					},
				},
				// Alimenté par app.addRecentDocument ; un clic déclenche open-file.
				...(isMac
					? [
							{
								role: "recentDocuments",
								submenu: [{ role: "clearRecentDocuments" }],
							} satisfies MenuItemConstructorOptions,
						]
					: []),
				{
					label: i18n.t("menu.createVersion"),
					enabled: inProject,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("versions:open", "create");
					},
				},
				{
					label: i18n.t("menu.versions"),
					enabled: inProject,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("versions:open", "history");
					},
				},
				{
					label: i18n.t("menu.preview"),
					enabled: inProject,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("preview:open");
					},
				},
				{
					label: i18n.t("menu.export"),
					enabled: inProject,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("export:open");
					},
				},
				{
					label: i18n.t("menu.closeProject"),
					accelerator: "CmdOrCtrl+Shift+W",
					enabled: inProject,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("project:close");
					},
				},
				{ type: "separator" },
				...(isMac ? [] : [settingsItem]),
				{
					label: i18n.t("menu.language"),
					submenu: LOCALES.map((locale) => ({
						label: LOCALE_NAMES[locale],
						type: "radio",
						checked: locale === getLocale(),
						click: () => setLocale(locale),
					})),
				},
				{
					label: i18n.t("menu.textLanguage"),
					enabled: textLanguage !== null,
					submenu: textLanguageItems(textLanguage),
				},
				{
					label: i18n.t("menu.typography"),
					type: "checkbox",
					checked: isTypographyEnabled(),
					click: ({ checked }) => setTypographyEnabled(checked),
				},
				{ type: "separator" },
				isMac ? { role: "close" } : { role: "quit" },
			],
		},
		{ role: "editMenu" },
		// Le contenu du rôle « viewMenu », précédé des modes d'écriture.
		{
			role: "viewMenu",
			submenu: [
				{
					label: i18n.t("menu.focusMode"),
					type: "checkbox",
					checked: focused !== null && isFocusMode(focused),
					enabled: inProject,
					accelerator: "CmdOrCtrl+Shift+D",
					// Seulement affiché : la page traite la touche (use-focus-mode.ts).
					registerAccelerator: false,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("focusMode:toggle");
						// La page peut refuser : la case ne suit que ce qu'elle signale.
						buildMenu();
					},
				},
				{
					label: i18n.t("menu.typewriter"),
					type: "checkbox",
					checked: isTypewriterEnabled(),
					click: ({ checked }) => setTypewriterEnabled(checked),
				},
				{ type: "separator" },
				{ role: "reload" },
				{ role: "forceReload" },
				{ role: "toggleDevTools" },
				{ type: "separator" },
				{ role: "resetZoom" },
				{ role: "zoomIn" },
				{ role: "zoomOut" },
				{ type: "separator" },
				{ role: "togglefullscreen" },
			],
		},
		{ role: "windowMenu" },
		...(isMac ? [] : [{ label: i18n.t("menu.help"), submenu: [updateItem] }]),
	];

	Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

export function setupMenu(): void {
	// Choix d'un dossier depuis le renderer (ex : emplacement d'un nouveau projet).
	ipcMain.handle("dialog:pickDirectory", (event) => {
		const window = BrowserWindow.fromWebContents(event.sender);
		return window ? pickDirectory(window) : null;
	});

	onWindowStateChange(buildMenu);

	onTypewriterChange(buildMenu);
	onLocaleChange(buildMenu);
	buildMenu();
}
