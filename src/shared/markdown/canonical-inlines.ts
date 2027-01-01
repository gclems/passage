import type { PmNode } from "./prosemirror";
import { sentenceBreaks } from "./sentences";

// Tient la place d'un saut de ligne dans le texte à plat.
const HARD_BREAK = "\uFFFC";

// Espaces perdues à la relecture : en bordure de paragraphe ou de ligne.
const EDGE_SPACES = /(?<=^|\uFFFC) +| +(?=\uFFFC|$)/g;

/**
 * Contenu d'un paragraphe prêt à écrire (SPEC §6.3) : une phrase par ligne,
 * sans espaces ni sauts de ligne en bordure, que Markdown ne sait représenter
 * que par des entités. Une phrase peut chevaucher plusieurs mises en forme :
 * on raisonne sur le texte à plat, puis on reporte les coupures sur les nœuds.
 */
export function canonicalInlines(inlines: PmNode[]): PmNode[] {
	const nodes = trimHardBreaks(inlines);
	const flat = nodes.map(flatText).join("");

	// Caractères à retirer (""), ou à remplacer par un retour à la ligne.
	const edits = new Map<number, string>();
	for (const { start, end } of sentenceBreaks(flat)) {
		for (let i = start; i < end; i++) edits.set(i, i === start ? "\n" : "");
	}
	for (const match of flat.matchAll(EDGE_SPACES)) {
		const end = match.index + match[0].length;
		for (let i = match.index; i < end; i++) edits.set(i, "");
	}

	let offset = 0;
	const edited = nodes.flatMap((node) => {
		const start = offset;
		const source = flatText(node);
		offset += source.length;
		if (node.type !== "text") return [node];

		let text = "";
		for (let i = 0; i < source.length; i++) {
			text += edits.get(start + i) ?? source[i];
		}
		return text === "" ? [] : [{ ...node, text }];
	});
	return trimMarks(edited);
}

/**
 * Retire les marks des espaces et sauts de ligne en bordure de mise en forme :
 * « ** gras** » n'est pas du gras en Markdown.
 */
function trimMarks(nodes: PmNode[]): PmNode[] {
	// Espaces de bordure isolées dans leurs propres nœuds.
	const pieces = nodes.flatMap((node) =>
		node.type === "text"
			? (node.text ?? "")
					.split(/^(\s+)|(\s+)$/)
					.filter(Boolean)
					.map((text) => ({ ...node, text }))
			: [node],
	);
	const isSpace = (node: PmNode) =>
		node.type === "hardBreak" || /^\s*$/.test(node.text ?? "");
	const has = (node: PmNode | undefined, type: string) =>
		node?.marks?.some((mark) => mark.type === type) ?? false;

	// Une espace garde une mark si le texte le plus proche la porte de chaque
	// côté, sans interruption.
	const reaches = (index: number, step: 1 | -1, type: string) => {
		for (let i = index + step; pieces[i]; i += step) {
			if (!isSpace(pieces[i])) return has(pieces[i], type);
			if (pieces[i].type === "text" && !has(pieces[i], type)) return false;
		}
		return false;
	};
	const trimmed = pieces.map((node, index) => {
		if (!node.marks || !isSpace(node)) return node;
		const marks = node.marks.filter(
			({ type }) => reaches(index, -1, type) && reaches(index, 1, type),
		);
		return { ...node, marks };
	});
	return mergeTexts(trimmed);
}

/** Réunit les textes voisins de même mise en forme : les échappements en dépendent. */
function mergeTexts(nodes: PmNode[]): PmNode[] {
	const key = (node: PmNode) =>
		(node.marks ?? [])
			.map((mark) => mark.type)
			.sort()
			.join();
	const merged: PmNode[] = [];
	for (const node of nodes) {
		const last = merged.at(-1);
		if (
			last?.type === "text" &&
			node.type === "text" &&
			key(last) === key(node)
		) {
			merged[merged.length - 1] = {
				...last,
				text: `${last.text ?? ""}${node.text ?? ""}`,
			};
		} else {
			merged.push(node);
		}
	}
	return merged;
}

/** Texte du nœud, un caractère par position. */
export function flatText(node: PmNode): string {
	if (node.type !== "text") return HARD_BREAK;
	return (node.text ?? "").replace(/[\t\r\n]/g, " ");
}

function isBlank(node: PmNode): boolean {
	return node.type === "hardBreak" || /^[ \t\r\n]*$/.test(node.text ?? "");
}

/** Retire les sauts de ligne sans texte avant ou après eux. */
function trimHardBreaks(nodes: PmNode[]): PmNode[] {
	const start = nodes.findIndex((node) => !isBlank(node));
	const end = nodes.findLastIndex((node) => !isBlank(node));
	// Les espaces en bordure sont dans EDGE_SPACES, si le nœud a du texte.
	return start === -1 ? [] : nodes.slice(start, end + 1);
}
