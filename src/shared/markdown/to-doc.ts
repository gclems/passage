import type { Nodes, Parents, Root } from "mdast";

import { markdownProcessor } from "./processor";
import type { PmMark, PmNode } from "./prosemirror";

const LINE_BREAK = /[ \t]*(?:\r\n|\r|\n)[ \t]*/g;

type Context = {
	/** Source Markdown, pour recopier telle quelle une syntaxe non gérée. */
	source: string;
};

type BlockHandler = (node: Nodes, context: Context) => PmNode[];
type InlineHandler = (
	node: Nodes,
	marks: PmMark[],
	context: Context,
) => PmNode[];

// Une entrée par type mdast pris en charge (SPEC §6.1). Ajouter une syntaxe
// revient à ajouter son handler ici et son inverse dans from-doc.ts.
const blockHandlers: Partial<Record<Nodes["type"], BlockHandler>> = {
	paragraph: (node, context) => [
		{ type: "paragraph", content: inlines(node as Parents, [], context) },
	],
	blockquote: (node, context) => [
		{ type: "blockquote", content: blocks(node as Parents, context) },
	],
	thematicBreak: () => [{ type: "horizontalRule" }],
};

const inlineHandlers: Partial<Record<Nodes["type"], InlineHandler>> = {
	// Un retour à la ligne simple vaut une espace en Markdown : c'est la
	// sérialisation (une phrase par ligne) qui décide des coupures.
	text: (node, marks) =>
		textNode((node as { value: string }).value.replace(LINE_BREAK, " "), marks),
	strong: (node, marks, context) =>
		inlines(node as Parents, [...marks, { type: "bold" }], context),
	emphasis: (node, marks, context) =>
		inlines(node as Parents, [...marks, { type: "italic" }], context),
	break: () => [{ type: "hardBreak" }],
};

/** Corps Markdown (sans front matter) vers un document ProseMirror. */
export function markdownToDoc(markdown: string): PmNode {
	const root = markdownProcessor.parse(markdown) as Root;
	return { type: "doc", content: blocks(root, { source: markdown }) };
}

function blocks(parent: Parents, context: Context): PmNode[] {
	const content = parent.children.flatMap((child) => {
		const handler = blockHandlers[child.type];
		if (handler) return handler(child, context);
		// Syntaxe hors schéma (titre, liste…) : gardée en texte brut plutôt
		// que perdue à la prochaine sauvegarde.
		return [{ type: "paragraph", content: rawLines(raw(child, context)) }];
	});
	// Le schéma exige au moins un bloc dans le document et les citations.
	return content.length > 0 ? content : [{ type: "paragraph" }];
}

function inlines(parent: Parents, marks: PmMark[], context: Context): PmNode[] {
	return parent.children.flatMap((child) => {
		const handler = inlineHandlers[child.type];
		if (handler) return handler(child, marks, context);
		return textNode(raw(child, context).replace(LINE_BREAK, " "), marks);
	});
}

function textNode(text: string, marks: PmMark[]): PmNode[] {
	// ProseMirror refuse les nœuds texte vides.
	if (text === "") return [];
	return [
		marks.length > 0 ? { type: "text", text, marks } : { type: "text", text },
	];
}

/** Texte brut dont les lignes restent séparées (éléments d'une liste…). */
function rawLines(text: string): PmNode[] {
	return text
		.split(LINE_BREAK)
		.flatMap((line, index) => [
			...(index > 0 ? [{ type: "hardBreak" }] : []),
			...textNode(line, []),
		]);
}

function raw(node: Nodes, { source }: Context): string {
	const start = node.position?.start.offset;
	const end = node.position?.end.offset;
	if (start === undefined || end === undefined) return "";
	return source.slice(start, end);
}
