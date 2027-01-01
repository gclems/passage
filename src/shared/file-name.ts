// « con » ou « aux » ne peuvent pas nommer un fichier sous Windows, même suivis
// d'une extension.
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;

// Lettres que la décomposition Unicode ne ramène pas à l'alphabet latin simple.
const LETTERS: Record<string, string | undefined> = {
	œ: "oe",
	æ: "ae",
	ß: "ss",
	ø: "o",
	ł: "l",
	đ: "d",
	ð: "d",
	þ: "th",
	ı: "i",
};

const MAX_LENGTH = 60;

/**
 * Nom lisible et sûr tiré d'un titre (« Le Chêne » : « le-chene »), fait de
 * lettres sans accent, de chiffres et de tirets. taken : noms déjà pris, sans
 * tenir compte de la casse. fallback : si le titre ne donne rien.
 */
export function toFileName(
	title: string,
	taken: Iterable<string>,
	fallback: string,
): string {
	const base =
		title
			.toLowerCase()
			.replace(/[œæßøłđðþı]/g, (letter) => LETTERS[letter] ?? "")
			.normalize("NFKD")
			.replace(/\p{M}/gu, "")
			.replace(/[^a-z0-9]+/g, "-")
			.slice(0, MAX_LENGTH)
			.replace(/^-|-$/g, "") || fallback;

	const used = new Set([...taken].map((name) => name.toLowerCase()));
	const isFree = (name: string) =>
		!used.has(name) && !WINDOWS_RESERVED_NAMES.test(name);
	let name = base;
	for (let i = 2; !isFree(name); i++) name = `${base}-${i}`;
	return name;
}
