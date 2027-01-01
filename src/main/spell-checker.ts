import { findSpellCheckerLanguage } from "@shared/language";
import { BrowserWindow, session } from "electron";

import { getLocale, onLocaleChange } from "./locale";
import { getTextLanguage, onWindowStateChange } from "./window-state";

let current: string | null | undefined;

/**
 * Le correcteur est commun à toutes les fenêtres (une seule session : en avoir
 * une par projet séparerait aussi leurs réglages d'affichage). Il suit la
 * fenêtre active : langue du texte de son projet, sinon celle de l'interface.
 */
function update(): void {
	const window = BrowserWindow.getFocusedWindow();
	// Application en arrière-plan : la langue de la dernière fenêtre est gardée.
	if (!window && current !== undefined) return;

	const { defaultSession } = session;
	const language = findSpellCheckerLanguage(
		(window && getTextLanguage(window)) ?? getLocale(),
		defaultSession.availableSpellCheckerLanguages,
	);
	if (language === current) return;
	current = language;
	// Sans dictionnaire pour cette langue, mieux vaut ne rien souligner que tout.
	defaultSession.setSpellCheckerLanguages(language ? [language] : []);
}

/** À appeler après setupLocale et avant la première fenêtre. */
export function setupSpellChecker(): void {
	// Sous macOS, c'est le système qui choisit la langue.
	if (process.platform === "darwin") return;
	// Dictionnaires téléchargés par Electron à la première utilisation d'une
	// langue : hors ligne, le texte n'est simplement pas vérifié.
	session.defaultSession.on(
		"spellcheck-dictionary-download-failure",
		(_event, language) =>
			console.warn(`Dictionnaire non téléchargé : ${language}`),
	);
	onWindowStateChange(update);
	onLocaleChange(update);
	update();
}
