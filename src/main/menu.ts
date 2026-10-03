import {
	BrowserWindow,
	dialog,
	ipcMain,
	Menu,
	type MenuItemConstructorOptions,
} from "electron";

async function pickProjectDirectory(
	window: BrowserWindow,
): Promise<string | null> {
	const result = await dialog.showOpenDialog(window, {
		properties: ["openDirectory", "createDirectory"],
	});
	if (result.canceled || result.filePaths.length === 0) return null;
	return result.filePaths[0];
}

async function openProject(window: BrowserWindow): Promise<void> {
	const path = await pickProjectDirectory(window);
	if (path) window.webContents.send("project:open", path);
}

export function setupMenu(): void {
	const isMac = process.platform === "darwin";

	// Le renderer peut aussi ouvrir le sélecteur (ex : bouton de l'écran d'accueil).
	ipcMain.handle("project:pick", (event) => {
		const window = BrowserWindow.fromWebContents(event.sender);
		return window ? pickProjectDirectory(window) : null;
	});

	// Le renderer signale chaque navigation : on active/désactive les entrées
	// du menu qui dépendent de la page courante.
	ipcMain.on("route:changed", (_event, pathname: string) => {
		const menu = Menu.getApplicationMenu();

		const openProject = menu?.getMenuItemById("open-project");
		if (openProject) openProject.enabled = !pathname.startsWith("/project");

		const closeProject = menu?.getMenuItemById("close-project");
		if (closeProject) closeProject.enabled = pathname.startsWith("/project");
	});

	// setApplicationMenu remplace tout le menu par défaut : on garde les rôles
	// natifs (édition, affichage, fenêtre) pour conserver copier/coller, etc.
	const template: MenuItemConstructorOptions[] = [
		...(isMac ? [{ role: "appMenu" } as const] : []),
		{
			label: "Fichier",
			submenu: [
				{
					id: "open-project",
					label: "Ouvrir un projet…",
					accelerator: "CmdOrCtrl+O",
					click: (_item, window) => {
						if (window instanceof BrowserWindow) openProject(window);
					},
				},
				{
					id: "close-project",
					label: "Fermer le projet",
					accelerator: "CmdOrCtrl+Shift+W",
					enabled: false,
					click: (_item, window) => {
						if (window instanceof BrowserWindow)
							window.webContents.send("project:close");
					},
				},
				{ type: "separator" },
				isMac ? { role: "close" } : { role: "quit" },
			],
		},
		{ role: "editMenu" },
		{ role: "viewMenu" },
		{ role: "windowMenu" },
	];

	Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
