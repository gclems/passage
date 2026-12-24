import type { BlockContent, PhrasingContent, Root, RootContent } from "mdast";

import { canonicalInlines } from "./canonical-inlines";
import { markdownProcessor } from "./processor";
import type { PmNode } from "./prosemirror";

type BlockHandler = (node: PmNode) => RootContent[];
type MarkHandler = (children: PhrasingContent[]) => PhrasingContent;

// Inverses des handlers de to-doc.ts.
const blockHandlers: Record<string, BlockHandler> = {
	paragraph: (node) => {
		const children = phrasing(canonicalInlines(node.content ?? []), []);
		// Un paragraphe vide n'a pas d'équivalent Markdown.
		return children.length > 0 ? [{ type: "paragraph", children }] : [];
	},
	blockquote: (node) => {
		const children = blocks(node.content ?? []) as BlockContent[];
		return children.length > 0 ? [{ type: "blockquote", children }] : [];
	},
	horizontalRule: () => [{ type: "thematicBreak" }],
};

const markHandlers: Record<string, MarkHandler> = {
	italic: (children) => ({ type: "emphasis", children }),
	bold: (children) => ({ type: "strong", children }),
};

// Ordre d'imbrication à longueur égale, pour une sortie déterministe.
const MARK_ORDER = Object.keys(markHandlers);

/** Document ProseMirror vers un corps Markdown canonique (sans front matter). */
export function docToMarkdown(doc: PmNode): string {
	const root: Root = { type: "root", children: blocks(doc.content ?? []) };
	return markdownProcessor.stringify(root);
}

function blocks(nodes: PmNode[]): RootContent[] {
	return nodes.flatMap((node) => {
		const handler = blockHandlers[node.type];
		if (!handler) throw new Error(`Nœud ProseMirror inconnu : ${node.type}`);
		return handler(node);
	});
}

function marksOf(node: PmNode): string[] {
	return (node.marks ?? []).map((mark) => mark.type);
}

/**
 * Contenu inline. ProseMirror porte les marks à plat sur chaque nœud texte,
 * mdast les imbrique : on ouvre à chaque fois la mark qui couvre la plus
 * longue suite de nœuds, pour limiter les « **a** **b** » redondants.
 */
function phrasing(nodes: PmNode[], open: string[]): PhrasingContent[] {
	const result: PhrasingContent[] = [];
	let i = 0;
	while (i < nodes.length) {
		const node = nodes[i];
		const candidates = marksOf(node).filter(
			(mark) => !open.includes(mark) && markHandlers[mark],
		);

		if (candidates.length === 0) {
			result.push(leaf(node));
			i++;
			continue;
		}

		let best = candidates[0];
		let bestEnd = runEnd(nodes, i, best);
		for (const mark of candidates.slice(1)) {
			const end = runEnd(nodes, i, mark);
			if (
				end > bestEnd ||
				(end === bestEnd && MARK_ORDER.indexOf(mark) < MARK_ORDER.indexOf(best))
			) {
				best = mark;
				bestEnd = end;
			}
		}

		result.push(
			markHandlers[best](phrasing(nodes.slice(i, bestEnd), [...open, best])),
		);
		i = bestEnd;
	}
	return result;
}

/**
 * Fin (exclue) de la suite de nœuds portant mark à partir de start. Un saut
 * de ligne ne coupe pas une mise en forme qui continue après lui.
 */
function runEnd(nodes: PmNode[], start: number, mark: string): number {
	let end = start + 1;
	for (let j = start + 1; j < nodes.length; j++) {
		if (marksOf(nodes[j]).includes(mark)) end = j + 1;
		else if (nodes[j].type !== "hardBreak") break;
	}
	return end;
}

function leaf(node: PmNode): PhrasingContent {
	if (node.type === "text") return { type: "text", value: node.text ?? "" };
	if (node.type === "hardBreak") return { type: "break" };
	throw new Error(`Nœud ProseMirror inconnu : ${node.type}`);
}
