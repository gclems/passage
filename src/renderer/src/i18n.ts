import { i18nOptions } from "@shared/i18n";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";

export const i18n = i18next.createInstance().use(initReactI18next);

/** Initialise avec la langue du main process, puis suit ses changements. */
export async function setupI18n(): Promise<void> {
	await i18n.init(i18nOptions(await window.api.getLocale()));
	document.documentElement.lang = i18n.language;

	window.api.onLocaleChange(async (locale) => {
		await i18n.changeLanguage(locale);
		document.documentElement.lang = locale;
	});
}
