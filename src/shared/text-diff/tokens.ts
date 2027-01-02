// Découpe d'un paragraphe en mots, espaces et signes, pour le comparer.

export type Token = {
	from: number;
	to: number;
	/** Ce que le lecteur en voit : sert à reconnaître un même mot. */
	key: string;
	isWord: boolean;
};

// Accents combinants et caractères sans largeur (trait d'union conditionnel…)
// font partie du caractère qui précède.
const ATTACHED = "[\\p{M}\\p{Cf}\\p{DI}]*";
const LETTERS = `(?:[\\p{L}\\p{N}]${ATTACHED})+`;
const APOSTROPHE = "['’ʼ]";

// « l’ » est un mot à part : changer « l’ami » en « l’amie » ne touche pas
// l'article. « aujourd’hui » et « quelqu’un » n'en font qu'un.
const ELISION = `(?<![\\p{L}\\p{N}])(?:[cdjlmnst]|(?:jus|lors|puis|quoi)?qu)${APOSTROPHE}(?=[\\p{L}\\p{N}])`;

const TOKEN = new RegExp(
	[
		ELISION,
		// « 10 000 » et « 3,5 » sont des nombres, « peut-être » est un mot.
		"\\d+(?:[.,\\u00A0\\u202F]\\d+)+(?![\\p{L}\\p{N}])",
		`${LETTERS}(?:(?:${APOSTROPHE}|[-\\u2010\\u2011])${LETTERS})*`,
		"\\n",
		"[^\\S\\n]+",
		"\\.{3}",
		`[^]${ATTACHED}`,
	].join("|"),
	"giu",
);

const HAS_LETTER = /[\p{L}\p{N}]/u;

export function tokenize(text: string): Token[] {
	return Array.from(text.matchAll(TOKEN), ({ 0: token, index }) => ({
		from: index,
		to: index + token.length,
		key: visibleText(token),
		isWord: HAS_LETTER.test(token),
	}));
}

/**
 * Texte tel qu'on le voit : deux textes qui ne diffèrent que par la sorte
 * d'espace ou d'apostrophe, un caractère invisible ou le codage d'un accent ont
 * le même. L'écart est alors signalé comme typographique.
 */
export function visibleText(text: string): string {
	return text
		.normalize("NFC")
		.replace(/[\p{Cf}\p{DI}]/gu, "")
		.replace(/[^\S\n]+/g, " ")
		.replace(/[’ʼ]/g, "'")
		.replace(/[\u2010\u2011]/g, "-")
		.replaceAll("...", "…");
}

/** true si rien ne s'en voit à l'écran. */
export function isInvisible(text: string): boolean {
	return text !== "" && /^[\p{Cc}\p{Cf}\p{DI}]+$/u.test(text) && text !== "\n";
}
