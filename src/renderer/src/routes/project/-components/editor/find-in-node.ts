import {
	createFinder,
	type FoldedText,
	foldText,
	type SearchQuery,
	type TextRange,
} from "@shared/text-search";
import type { Node } from "@tiptap/pm/model";

/** Résultat dans un document, à sa position dans l'éditeur. */
export type TextMatch = {
	from: number;
	to: number;
	/** Paragraphe entier, un caractère par position, et le résultat dedans. */
	text: string;
	range: TextRange;
};

type Block = { text: string; exact?: FoldedText; loose?: FoldedText };

// Un nœud ne change jamais : une saisie ne remplace que son paragraphe, et lui
// seul est à replier.
const blocks = new WeakMap<Node, Block>();

/** Cherche dans chaque paragraphe, jamais à cheval sur deux. */
export function findInNode(doc: Node, query: SearchQuery): TextMatch[] {
	const find = createFinder(query);
	if (!find) return [];
	const mode = query.exact ? "exact" : "loose";
	const matches: TextMatch[] = [];
	doc.descendants((node, pos) => {
		if (!node.isTextblock) return true;
		let block = blocks.get(node);
		if (!block) {
			// U+FFFC pour un saut de ligne (cf. foldText).
			const text = node.textBetween(0, node.content.size, undefined, "\uFFFC");
			block = { text };
			blocks.set(node, block);
		}
		const { text } = block;
		block[mode] ??= foldText(text, { exact: query.exact, syntax: true });
		for (const range of find(block[mode])) {
			matches.push({
				from: pos + 1 + range.start,
				to: pos + 1 + range.end,
				text,
				range,
			});
		}
		return false;
	});
	return matches;
}

/**
 * Retrouve un résultat dans un document qui a pu changer depuis : au même
 * endroit d'un paragraphe identique. null s'il n'y est plus, ou s'il y a
 * plusieurs paragraphes identiques dont aucun n'est resté en place.
 */
export function relocateMatch(
	doc: Node,
	query: SearchQuery,
	{ from, text, range }: TextMatch,
): TextMatch | null {
	const same = findInNode(doc, query).filter(
		(match) => match.text === text && match.range.start === range.start,
	);
	const unmoved = same.find((match) => match.from === from);
	return unmoved ?? (same.length === 1 ? same[0] : null);
}
