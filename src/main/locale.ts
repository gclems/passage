import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
	FALLBACK_LOCALE,
	i18nOptions,
	isLocale,
	type Locale,
	resolveLocale,
} from "@shared/i18n";
import { app, BrowserWindow, ipcMain } from "electron";
import i18next from "i18next";

import { writeAtomic } from "./write-atomic";

// Le main process est la seule source de vérité pour la langue : le renderer
// la lit au démarrage et est prévenu de chaque changement.
export const i18n = i18next.createInstance();
i18n.init(i18nOptions(FALLBACK_LOCALE));

const listeners = new Set<(locale: Locale) => void>();

function settingsFile(): string {
	return join(app.getPath("userData"), "settings.json");
}

async function readSettings(): Promise<Record<string, unknown>> {
	try {
		return JSON.parse(await readFile(settingsFile(), "utf8"));
	} catch {
		return {};
	}
}

async function saveLocale(locale: Locale): Promise<void> {
	const settings = await readSettings();
	await writeAtomic(
		settingsFile(),
		JSON.stringify({ ...settings, locale }, null, "\t"),
	);
}

export function getLocale(): Locale {
	return i18n.language as Locale;
}

/** Appelé à chaque changement de langue (ex : reconstruire le menu natif). */
export function onLocaleChange(listener: (locale: Locale) => void): void {
	listeners.add(listener);
}

export async function setLocale(locale: Locale): Promise<void> {
	if (locale === getLocale()) return;

	await i18n.changeLanguage(locale);
	await saveLocale(locale);
	for (const listener of listeners) listener(locale);
	for (const window of BrowserWindow.getAllWindows()) {
		window.webContents.send("locale:changed", locale);
	}
}

/** Langue enregistrée, sinon celle du système. À appeler une fois l'app prête. */
export async function setupLocale(): Promise<void> {
	const { locale } = await readSettings();
	await i18n.changeLanguage(
		isLocale(locale)
			? locale
			: resolveLocale(app.getPreferredSystemLanguages()),
	);

	ipcMain.handle("locale:get", () => getLocale());
	ipcMain.handle("locale:set", async (_event, locale: unknown) => {
		if (isLocale(locale)) await setLocale(locale);
	});
}
