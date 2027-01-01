/** Langues proposées pour le texte d'un projet, en plus de celle qu'il a déjà. */
export const TEXT_LANGUAGES = [
	"fr",
	"en-US",
	"en-GB",
	"de",
	"es",
	"it",
	"nl",
	"pt-PT",
	"pt-BR",
];

/** Forme canonique d'un tag BCP 47 (« FR-ca » → « fr-CA »), null s'il est invalide. */
export function normalizeLanguage(value: unknown): string | null {
	if (typeof value !== "string") return null;
	try {
		return Intl.getCanonicalLocales(value.trim())[0] ?? null;
	} catch {
		return null;
	}
}

function baseLanguage(language: string): string {
	return language.toLowerCase().split("-")[0];
}

export function isFrench(language: string): boolean {
	return baseLanguage(language) === "fr";
}

/** Nom d'une langue, dans la langue de l'interface. */
export function languageName(language: string, locale: string): string {
	try {
		const names = new Intl.DisplayNames([locale], { type: "language" });
		const name = names.of(language) ?? language;
		return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
	} catch {
		// Tag valide mais à extension (« fr-x-perso »), refusé par DisplayNames.
		return language;
	}
}

/**
 * Dictionnaire à utiliser pour une langue, parmi ceux du correcteur : le même
 * tag, sinon la langue sans sa région, sinon une de ses régions. null si aucun.
 */
export function findSpellCheckerLanguage(
	language: string,
	available: readonly string[],
): string | null {
	const base = baseLanguage(language);
	return (
		available.find((tag) => tag.toLowerCase() === language.toLowerCase()) ??
		available.find((tag) => tag.toLowerCase() === base) ??
		available.find((tag) => baseLanguage(tag) === base) ??
		null
	);
}
