import type { PmNode } from "../markdown/prosemirror";

// Un texte à comparer, à plat : une suite de paragraphes et de séparateurs, où
// chaque caractère porte sa mise en forme.

export const BOLD = 1;
export const ITALIC = 2;

export type Block = {
	kind: "paragraph" | "sceneBreak";
	/** Texte du paragraphe. « \n » : saut de ligne dans le paragraphe. */
	text: string;
	/** Mise en forme de chaque caractère : BOLD et ITALIC, additionnés. */
	marks: Uint8Array;
	/** Nombre de citations qui contiennent ce paragraphe. */
	quoteDepth: number;
	/** Combien d'entre elles commencent avec lui. */
	openedQuotes: number;
};

/** Partie d'un paragraphe dont la mise en forme est la même partout. */
export type Run = { text: string; bold: boolean; italic: boolean };

export function docToBlocks(doc: PmNode): Block[] {
	const blocks: Block[] = [];
	const visit = (nodes: PmNode[], quoteDepth: number): void => {
		for (const node of nodes) {
			if (node.type === "blockquote") {
				const first = blocks.length;
				visit(node.content ?? [], quoteDepth + 1);
				if (blocks.length > first) blocks[first].openedQuotes++;
				continue;
			}
			blocks.push({ ...readInlines(node), quoteDepth, openedQuotes: 0 });
		}
	};
	visit(doc.content ?? [], 0);
	// Un texte vide est un paragraphe vide, que le schéma exige.
	return blocks.length === 1 && isEmptyText(blocks[0]) ? [] : blocks;
}

function isEmptyText({ kind, text, quoteDepth }: Block): boolean {
	return kind === "paragraph" && text === "" && quoteDepth === 0;
}

function readInlines(node: PmNode): Pick<Block, "kind" | "text" | "marks"> {
	if (node.type === "horizontalRule") {
		return { kind: "sceneBreak", text: "", marks: new Uint8Array() };
	}
	const inlines = (node.content ?? []).map((inline) => ({
		text: inline.type === "hardBreak" ? "\n" : (inline.text ?? ""),
		marks: (inline.marks ?? []).reduce(
			(marks, { type }) =>
				marks | (type === "bold" ? BOLD : 0) | (type === "italic" ? ITALIC : 0),
			0,
		),
	}));
	const text = inlines.map(({ text }) => text).join("");
	const marks = new Uint8Array(text.length);
	let offset = 0;
	for (const inline of inlines) {
		marks.fill(inline.marks, offset, offset + inline.text.length);
		offset += inline.text.length;
	}
	return { kind: "paragraph", text, marks };
}

/** Texte entre deux positions, découpé là où la mise en forme change. */
export function blockRuns(
	{ text, marks }: Block,
	from = 0,
	to = text.length,
): Run[] {
	const runs: Run[] = [];
	let start = from;
	for (let index = from + 1; index <= to; index++) {
		if (index < to && marks[index] === marks[start]) continue;
		runs.push({
			text: text.slice(start, index),
			bold: (marks[start] & BOLD) !== 0,
			italic: (marks[start] & ITALIC) !== 0,
		});
		start = index;
	}
	return runs;
}
