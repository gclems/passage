import {
	app,
	type ContextMenuParams,
	Menu,
	type MenuItemConstructorOptions,
	type WebContents,
} from "electron";

import { i18n } from "./locale";

/** Menu d'un champ modifiable, null ailleurs. */
export function contextMenuTemplate(
	webContents: WebContents,
	params: Pick<
		ContextMenuParams,
		"isEditable" | "misspelledWord" | "dictionarySuggestions" | "editFlags"
	>,
): MenuItemConstructorOptions[] | null {
	const { isEditable, misspelledWord, dictionarySuggestions, editFlags } =
		params;
	if (!isEditable) return null;

	const spelling: MenuItemConstructorOptions[] = misspelledWord
		? [
				...(dictionarySuggestions.length > 0
					? dictionarySuggestions.map((suggestion) => ({
							label: suggestion,
							click: () => webContents.replaceMisspelling(suggestion),
						}))
					: [{ label: i18n.t("contextMenu.noSuggestion"), enabled: false }]),
				{ type: "separator" },
				{
					label: i18n.t("contextMenu.addToDictionary"),
					click: () => {
						webContents.session.addWordToSpellCheckerDictionary(misspelledWord);
					},
				},
				{ type: "separator" },
			]
		: [];

	return [
		...spelling,
		{
			role: "cut",
			label: i18n.t("contextMenu.cut"),
			enabled: editFlags.canCut,
		},
		{
			role: "copy",
			label: i18n.t("contextMenu.copy"),
			enabled: editFlags.canCopy,
		},
		{
			role: "paste",
			label: i18n.t("contextMenu.paste"),
			enabled: editFlags.canPaste,
		},
		{ type: "separator" },
		{
			role: "selectAll",
			label: i18n.t("contextMenu.selectAll"),
			enabled: editFlags.canSelectAll,
		},
	];
}

/**
 * Menu contextuel natif des champs de texte. Chromium n'émet pas cet événement
 * quand la page affiche son propre menu (barre latérale).
 */
export function setupContextMenu(): void {
	app.on("browser-window-created", (_event, window) => {
		const { webContents } = window;
		webContents.on("context-menu", (_event, params) => {
			const template = contextMenuTemplate(webContents, params);
			if (template) Menu.buildFromTemplate(template).popup({ window });
		});
	});
}
