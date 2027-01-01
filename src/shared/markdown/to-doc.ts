import type { Nodes, Paragraph, Parents, PhrasingContent, Root } from "mdast";

import { NOTE_CALL, NOTE_DEFINITION } from "./pandoc-syntax";
import { markdownProcessor } from "./processor";
import type { PmMark, PmNode } from "./prosemirror";

const LINE_BREAK = /[ \t]*(?:\r\n|\r|\n)[ \t]*/g;

const NEXT_NOTE = new RegExp(
	`[ \\t]*(?:\\r\\n|\\r|\\n)[ \\t]*(?=${NOTE_CALL}:)`,
	"u",
);

// Paragraphe fait de définitions de liens (« [a]: https://… »), hors schéma.
const LINK_DEFINITIONS =
	/^(?:\[(?!\^)[^[\]\r\n]+\]:[ \t]*\S+(?:[ \t]+["'(].*)?[ \t]*(?:\r?\n|$))+$/;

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
	paragraph: (node, context) => {
		const source = raw(node, context);
		if (LINK_DEFINITIONS.test(source)) {
			return [{ type: "paragraph", content: rawLines(source) }];
		}
		const { children } = node as Paragraph;
		const parts = NOTE_DEFINITION.test(source)
			? splitNotes(children)
			: [children];
		return parts.map((children) => ({
			type: "paragraph",
			content: inlines({ type: "paragraph", children }, [], context),
		}));
	},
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

/** Définitions de notes qui se suivent sans ligne vide : une par paragraphe. */
function splitNotes(children: PhrasingContent[]): PhrasingContent[][] {
	const parts: PhrasingContent[][] = [[]];
	for (const child of children) {
		if (child.type !== "text") {
			parts.at(-1)?.push(child);
			continue;
		}
		const [first, ...others] = child.value.split(NEXT_NOTE);
		parts.at(-1)?.push({ ...child, value: first });
		for (const value of others) parts.push([{ ...child, value }]);
	}
	return parts;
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
