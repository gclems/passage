import { flatText } from "./markdown/canonical-inlines";
import { findPandocSyntax, NOTE_DEFINITION } from "./markdown/pandoc-syntax";
import type { PmNode } from "./markdown/prosemirror";

// Comptage du texte visible (SPEC §6.4).

export type TextCount = {
	words: number;
	/** Signes, espaces comprises. */
	characters: number;
	/** Signes, hors espaces. */
	charactersWithoutSpaces: number;
};

export const EMPTY_COUNT: TextCount = {
	words: 0,
	characters: 0,
	charactersWithoutSpaces: 0,
};

// U+FFFC tient la place d'un saut de ligne dans un paragraphe (cf. flatText) :
// il sépare deux mots, mais n'est pas un signe.

// Espaces en bordure de paragraphe ou de ligne, retirées à l'enregistrement.
const EDGE_SPACES = /(?<=^|\uFFFC)[ \t\r\n]+|[ \t\r\n]+(?=\uFFFC|$)/g;

// Un accent combinant fait partie de la lettre qui le porte, et un caractère
// de contrôle ou de format (trait d'union conditionnel…) ne se voit pas.
const CHARACTER = /[^\p{M}\p{Cf}\p{Cc}\uFFFC]|[\t\r\n]/gu;
const SPACE = /\s/u;

// Espace insécable entre deux tranches d'un nombre : « 10 000 » est un mot.
const DIGIT_GROUPING = /(?<=\d)[\u00A0\u202F](?=\d{3}(?!\d))/g;
const WORD_SEPARATOR = /[\s—\uFFFC]+/u;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

export function addCounts(a: TextCount, b: TextCount): TextCount {
	return {
		words: a.words + b.words,
		characters: a.characters + b.characters,
		charactersWithoutSpaces:
			a.charactersWithoutSpaces + b.charactersWithoutSpaces,
	};
}

/**
 * Compte un paragraphe, ou sa partie entre from et to. text est le paragraphe
 * entier, un caractère par position (cf. flatText) : une syntaxe à ignorer
 * n'est reconnue qu'en entier.
 */
export function countText(text: string, from = 0, to = text.length): TextCount {
	const visible = visibleText(text, from, to);
	const characters = visible.match(CHARACTER) ?? [];
	return {
		words: visible
			.replace(DIGIT_GROUPING, "")
			.split(WORD_SEPARATOR)
			.filter((word) => LETTER_OR_DIGIT.test(word)).length,
		characters: characters.length,
		charactersWithoutSpaces: characters.filter((char) => !SPACE.test(char))
			.length,
	};
}

/** Compte un document ou un de ses blocs. */
export function countDoc(node: PmNode): TextCount {
	const content = node.content ?? [];
	return node.type === "paragraph"
		? countText(content.map(flatText).join(""))
		: content.map(countDoc).reduce(addCounts, EMPTY_COUNT);
}

/**
 * Appels de note, crochets et attributs des spans et des références, dans un
 * paragraphe : ils ne font pas partie du texte visible.
 */
export function syntaxRanges(text: string): { start: number; end: number }[] {
	const { spans, literals } = findPandocSyntax(text);
	return [
		...spans.map(({ start }) => ({ start, end: start + 1 })),
		// Un crochet seul, à l'intérieur d'un span, est du texte de l'auteur.
		...literals.filter(({ start, end }) => end - start > 1),
	].sort((a, b) => a.start - b.start);
}

/** Texte entre from et to, sans la syntaxe Pandoc ni les espaces de bordure. */
function visibleText(text: string, from: number, to: number): string {
	if (NOTE_DEFINITION.test(text)) return "";

	const hidden = [
		...syntaxRanges(text),
		...Array.from(text.matchAll(EDGE_SPACES), ({ 0: spaces, index }) => ({
			start: index,
			end: index + spaces.length,
		})),
	].sort((a, b) => a.start - b.start);

	let visible = "";
	let position = from;
	for (const { start, end } of hidden) {
		visible += text.slice(position, Math.max(position, Math.min(start, to)));
		position = Math.max(position, end);
	}
	return visible + text.slice(position, Math.max(position, to));
}
