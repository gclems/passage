import type { InitOptions } from "i18next";

import { en } from "./locales/en";
import { fr } from "./locales/fr";

export const LOCALES = ["en", "fr"] as const;
export type Locale = (typeof LOCALES)[number];

export const FALLBACK_LOCALE: Locale = "en";

/** Nom de chaque langue dans sa propre langue (sélecteur de langue). */
export const LOCALE_NAMES: Record<Locale, string> = {
	en: "English",
	fr: "Français",
};

export function isLocale(value: unknown): value is Locale {
	return LOCALES.includes(value as Locale);
}

/** Première langue supportée parmi des tags BCP 47 (« fr-FR » → « fr »), sinon la langue de repli. */
export function resolveLocale(tags: readonly string[]): Locale {
	for (const tag of tags) {
		const language = tag.toLowerCase().split(/[-_]/)[0];
		if (isLocale(language)) return language;
	}
	return FALLBACK_LOCALE;
}

/** Options communes au main process et au renderer. */
export function i18nOptions(lng: Locale): InitOptions {
	return {
		lng,
		fallbackLng: FALLBACK_LOCALE,
		supportedLngs: LOCALES,
		resources: {
			en: { translation: en },
			fr: { translation: fr },
		},
		// Ressources embarquées : init synchrone.
		initAsync: false,
		// React échappe déjà, et le main n'écrit jamais de HTML.
		interpolation: { escapeValue: false },
	};
}
