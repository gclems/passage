// Spans, références et notes de Pandoc (SPEC §6.1, §8.1). L'éditeur les garde
// en texte brut : on les reconnaît dans ce texte pour les réécrire tels quels.

// Un souligné isolé entre deux lettres n'est jamais lu comme de l'italique.
const WORD = "[\\p{L}\\p{M}\\p{N}]+";
const NAME = `${WORD}(?:(?:_|-+)${WORD})*`;
// Entre guillemets, tout sauf ce que Markdown lirait comme une mise en forme.
const QUOTED = '"[^"\\\\*_`<>&{}[\\]\\r\\n\\uFFFC]*"';
const VALUE = `(?:${NAME}(?:\\.${NAME})*|${QUOTED})`;
const ATTRIBUTE = `(?:[.#]${NAME}|${NAME}=${VALUE})`;

/** Appel de note : [^1]. */
export const NOTE_CALL = `\\[\\^${NAME}\\]`;

/** Fin d'un span et ses attributs : ]{.smallcaps}, ]{ref=chars.alice alias=x}. */
export const SPAN_END = `\\]\\{${ATTRIBUTE}(?: +${ATTRIBUTE})*\\}`;

/** Début d'une définition de note : « [^1]: ». */
export const NOTE_DEFINITION = new RegExp(`^${NOTE_CALL}:`, "u");

const TOKEN = new RegExp(`${NOTE_CALL}|\\[|${SPAN_END}|\\]`, "gu");

type Range = { start: number; end: number };

type PandocSyntax = {
	/** Spans entiers, du crochet ouvrant à l'accolade fermante. */
	spans: Range[];
	/** Caractères de syntaxe, à écrire sans échappement. */
	literals: Range[];
};

export function findPandocSyntax(text: string): PandocSyntax {
	const spans: Range[] = [];
	const literals: Range[] = [];
	const brackets: number[] = [];
	// Crochets ouvrants qui ont leur fermant, même sans attributs.
	const closed: number[] = [];

	for (const { 0: token, index } of text.matchAll(TOKEN)) {
		const end = index + token.length;
		if (token === "[") {
			brackets.push(index);
		} else if (token.startsWith("[")) {
			literals.push({ start: index, end });
		} else {
			const start = brackets.pop();
			if (start === undefined) continue;
			closed.push(start);
			if (token === "]") continue;
			spans.push({ start, end });
			literals.push({ start: index, end });
		}
	}

	// Dans un span, échapper un seul crochet d'une paire le fermerait trop tôt.
	for (const start of closed) {
		if (spans.some((span) => span.start <= start && start < span.end)) {
			literals.push({ start, end: start + 1 });
		}
	}
	return { spans, literals };
}
