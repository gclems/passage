import {
	addCounts,
	countText,
	EMPTY_COUNT,
	type TextCount,
} from "@shared/text-count";
import type { Node } from "@tiptap/pm/model";
import type { Selection } from "@tiptap/pm/state";

// Un nœud ne change jamais : une saisie ne remplace que son paragraphe et ses
// ancêtres, et seul ce paragraphe est recompté.
const counts = new WeakMap<Node, TextCount>();

/** Compte un document de l'éditeur, ou un de ses blocs. */
export function countNode(node: Node): TextCount {
	const known = counts.get(node);
	if (known) return known;
	const count = node.isTextblock
		? countText(blockText(node))
		: node.children.map(countNode).reduce(addCounts, EMPTY_COUNT);
	counts.set(node, count);
	return count;
}

/** Compte le texte sélectionné, null s'il n'y en a pas. */
export function countSelection({
	$from,
	from,
	to,
	empty,
}: Selection): TextCount | null {
	if (empty) return null;
	let count = EMPTY_COUNT;
	$from.doc.nodesBetween(from, to, (node, pos) => {
		if (!node.isTextblock) return true;
		const start = Math.max(0, from - pos - 1);
		const end = Math.min(node.content.size, to - pos - 1);
		count = addCounts(
			count,
			start === 0 && end === node.content.size
				? countNode(node)
				: countText(blockText(node), start, end),
		);
		return false;
	});
	return count.characters > 0 ? count : null;
}

/** Un caractère par position, U+FFFC pour un saut de ligne (cf. countText). */
function blockText(node: Node): string {
	return node.textBetween(0, node.content.size, undefined, "\uFFFC");
}
