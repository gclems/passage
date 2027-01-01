import { NOTE_CALL, NOTE_DEFINITION } from "@shared/markdown/pandoc-syntax";

const NBSP = "\u00A0";
/** Espace fine insécable. */
const NNBSP = "\u202F";

/** Remplacement à faire dans le texte du paragraphe. */
export type TypographicEdit = { from: number; to: number; insert: string };

type Context = {
	/** Texte avant le caractère tapé. */
	before: string;
	typed: string;
	/** Texte après le curseur. */
	after: string;
	cursor: number;
};

type Rule = (context: Context) => TypographicEdit | null;

// Adresse web en cours de saisie.
const URL = /(?:\w:\/\/|(?<![^\s(«])www\.)\S*$/;
// Attributs d'un span ou d'une référence, étiquette d'un appel de note.
const PANDOC_SYNTAX = /\]\{[^}]*$|\[\^[^\]\s]*$/;
const NOTE_LABEL = new RegExp(`^${NOTE_CALL}$`, "u");

// U+FFFC : saut de ligne.
const LINE_START = /(?:^|\uFFFC) ?$/;
const HARD_SPACE = /[\u00A0\u202F]$/;
// Ce qui précède un mot : un guillemet tapé ici s'ouvre.
const BEFORE_WORD = /(?:^|[\s\uFFFC([{«“—–’':-])$/;
// La même chose dans une citation ouverte, où il la ferme le plus souvent :
// après une espace (« mot ") ou un tiret d'interruption (« Mais je —").
const BEFORE_NESTED_WORD = /(?:[\uFFFC([{“’']|[—–-]\s+)$/;
// Pas d'espace entre ces signes et celui qui les suit : « ?! », « (!) ».
const NO_SPACE_AFTER = /(?:[!?…;:([{«“]|\.\.)$/;
const URL_SCHEME = /(?:^|[^\p{L}])(?:https?|ftp|file|mailto)$/iu;

/**
 * Typographie française à la saisie (SPEC §6.2) : remplacement qu'entraîne le
 * caractère qui vient d'être tapé, juste avant cursor, ou null. text est celui
 * du paragraphe, un caractère par position.
 */
export function typographicEdit(
	text: string,
	cursor: number,
): TypographicEdit | null {
	const typed = text[cursor - 1];
	const rule = rules.get(typed);
	if (!rule) return null;

	const before = text.slice(0, cursor - 1);
	const isSyntax = [NOTE_DEFINITION, PANDOC_SYNTAX, URL].some((syntax) =>
		syntax.test(before),
	);
	if (isSyntax) return null;
	return rule({ before, typed, after: text.slice(cursor), cursor });
}

const openingQuote: Rule = ({ after, cursor, typed }) => {
	const insert = /^[\u00A0\u202F]/.test(after) ? "«" : `«${NBSP}`;
	return insert === typed ? null : { from: cursor - 1, to: cursor, insert };
};

const closingQuote: Rule = (context) => spaced(context, NBSP, "»");

const straightQuote: Rule = (context) => {
	const { before } = context;
	// Le précédent est resté droit (remplacement annulé) : celui-ci le ferme.
	if (count(before, '"') % 2 === 1) return null;
	const isOpen = count(before, "«") > count(before, "»");
	return (isOpen ? BEFORE_NESTED_WORD : BEFORE_WORD).test(before)
		? openingQuote(context)
		: closingQuote(context);
};

const highSign: Rule = (context) =>
	NO_SPACE_AFTER.test(context.before)
		? null
		: spaced(context, NNBSP, context.typed);

const colon: Rule = (context) => {
	const { before } = context;
	// Après un chiffre, c'est peut-être une heure (10:30) : la frappe suivante
	// le dira.
	const isTight =
		/\d$/.test(before) ||
		[URL_SCHEME, NOTE_LABEL, NO_SPACE_AFTER].some((rule) => rule.test(before));
	return isTight ? null : spaced(context, NBSP, ":");
};

const space: Rule = ({ before, cursor }) => {
	// Tiret de dialogue.
	if (before === "-" || before === "—") {
		return { from: 0, to: cursor, insert: `—${NBSP}` };
	}
	// L'espace est déjà là : celle que l'auteur tape par habitude est en trop.
	if (/(?:^—|«)[\u00A0\u202F]$/.test(before)) {
		return { from: cursor - 1, to: cursor, insert: "" };
	}
	// « En 1945: » : ce n'était pas une heure.
	if (/\d:$/.test(before)) {
		return { from: cursor - 2, to: cursor - 1, insert: `${NBSP}:` };
	}
	return null;
};

const apostrophe: Rule = ({ cursor }) => ({
	from: cursor - 1,
	to: cursor,
	insert: "’",
});

const ellipsis: Rule = ({ before, after, cursor }) =>
	/(?:^|[^.])\.\.$/.test(before) && !after.startsWith(".")
		? { from: cursor - 3, to: cursor, insert: "…" }
		: null;

const dash: Rule = ({ before, after, cursor }) =>
	/(?:^|[^-])-$/.test(before) && !after.startsWith("-")
		? { from: cursor - 2, to: cursor, insert: "—" }
		: null;

const rules = new Map<string, Rule>([
	['"', straightQuote],
	["«", openingQuote],
	["»", closingQuote],
	[";", highSign],
	["!", highSign],
	["?", highSign],
	[":", colon],
	["'", apostrophe],
	[".", ellipsis],
	["-", dash],
	[" ", space],
]);

/**
 * Remplace le caractère tapé par sign précédé d'une espace insécable, sauf en
 * début de ligne ou s'il y en a déjà une. Une espace ordinaire, qui laisserait
 * le signe passer seul à la ligne, devient insécable.
 */
function spaced(
	{ before, typed, cursor }: Context,
	space: string,
	sign: string,
): TypographicEdit | null {
	const from = cursor - 1;
	if (LINE_START.test(before) || HARD_SPACE.test(before)) {
		return sign === typed ? null : { from, to: cursor, insert: sign };
	}
	return {
		from: before.endsWith(" ") ? from - 1 : from,
		to: cursor,
		insert: `${space}${sign}`,
	};
}

function count(text: string, character: string): number {
	return text.split(character).length - 1;
}
