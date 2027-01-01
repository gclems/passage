import { flatText } from "@shared/markdown/canonical-inlines";
import {
	findPandocSyntax,
	NOTE_CALL,
	NOTE_DEFINITION,
} from "@shared/markdown/pandoc-syntax";
import type { PmNode } from "@shared/markdown/prosemirror";

import type { ExportFormat } from "../../preload/exporter";
import type { ExportBook, ExportNode } from "./read-book";

// Le tome est donné à Pandoc déjà analysé, dans sa représentation JSON plutôt
// qu'en Markdown : il n'interprète donc rien dans le texte (« @nom », « $x$ »,
// « H~2~O », HTML…) et n'y remplace rien (guillemets, tirets, espaces).

/** Version de la représentation JSON de Pandoc 3.15 (pandoc-types). */
const API_VERSION = [1, 24];

/** Pandoc et Word connaissent neuf niveaux de titre, HTML et l'EPUB six. */
const MAX_LEVEL = 6;

type Attributes = [id: string, classes: string[], values: [string, string][]];

type Inline =
	| { t: "Str"; c: string }
	| { t: "Space" | "LineBreak" }
	| { t: "Emph" | "Strong" | "SmallCaps"; c: Inline[] }
	| { t: "Note"; c: Block[] };

type Block =
	| { t: "Para"; c: Inline[] }
	| { t: "Header"; c: [number, Attributes, Inline[]] }
	| { t: "BlockQuote"; c: Block[] }
	| { t: "HorizontalRule" }
	| { t: "Div"; c: [Attributes, Block[]] };

type MetaValue =
	| { t: "MetaInlines"; c: Inline[] }
	| { t: "MetaString"; c: string }
	| { t: "MetaList"; c: MetaValue[] };

export type PandocDocument = {
	"pandoc-api-version": number[];
	meta: Record<string, MetaValue>;
	blocks: Block[];
};

/** Style de paragraphe du séparateur dans resources/export/reference.docx. */
const SCENE_BREAK_STYLE = "Scene Break";

/**
 * Document Pandoc d'un tome (règles : SPEC §6.6). depth : niveau de titre le plus
 * profond, 0 sans aucun titre.
 */
export function bookToPandoc(
	book: ExportBook,
	language: string,
	format: ExportFormat,
): { document: PandocDocument; depth: number } {
	const blocks: Block[] = [];
	let depth = 0;
	let headings = 0;
	// Blocs d'une scène qui précède sans titre entre les deux.
	let previousScene: Block[] | null = null;

	const visit = (node: ExportNode, level: number): void => {
		const body = convertDocument(node.body, format);
		if (node.hasHeading) {
			headings++;
			depth = Math.max(depth, level);
			blocks.push({
				t: "Header",
				c: [level, [`section-${headings}`, [], []], plainText(node.title)],
			});
			previousScene = null;
			blocks.push(...body);
		} else if (body.length > 0) {
			// L'auteur a pu écrire lui-même le séparateur au bord d'une scène.
			if (
				previousScene &&
				!isSceneBreak(previousScene.at(-1)) &&
				!isSceneBreak(body[0])
			) {
				blocks.push(sceneBreak(format));
			}
			blocks.push(...body);
			previousScene = body;
		}
		const childLevel = node.hasHeading ? Math.min(level + 1, MAX_LEVEL) : level;
		for (const child of node.children) visit(child, childLevel);
	};
	for (const node of book.nodes) visit(node, 1);

	const meta: Record<string, MetaValue> = {
		title: { t: "MetaInlines", c: plainText(book.title) },
		lang: { t: "MetaString", c: language },
	};
	if (book.authors.length > 0) {
		meta.author = {
			t: "MetaList",
			c: book.authors.map((name) => ({
				t: "MetaInlines",
				c: plainText(name),
			})),
		};
	}
	return {
		document: { "pandoc-api-version": API_VERSION, meta, blocks },
		depth,
	};
}

/** Forme que sceneBreak donne au séparateur, selon le format. */
function isSceneBreak(block: Block | undefined): boolean {
	return block?.t === "HorizontalRule" || block?.t === "Div";
}

function sceneBreak(format: ExportFormat): Block {
	if (format === "epub") return { t: "HorizontalRule" };
	// Word n'a pas de séparateur : un trait dessiné serait difficile à modifier.
	return {
		t: "Div",
		c: [
			["", [], [["custom-style", SCENE_BREAK_STYLE]]],
			[{ t: "Para", c: [{ t: "Str", c: "*\u00A0*\u00A0*" }] }],
		],
	};
}

/** Notes d'un document par étiquette : leurs numéros ne valent que dans le fichier. */
type Notes = Map<string, PmNode>;

const CALLS = new RegExp(NOTE_CALL, "gu");

function paragraphText(paragraph: PmNode): string {
	return (paragraph.content ?? []).map(flatText).join("");
}

/** Étiquette de la note que ce paragraphe définit, crochets compris. */
function definedNote(text: string): string | null {
	return NOTE_DEFINITION.exec(text)?.[0].slice(0, -1) ?? null;
}

function convertDocument(doc: PmNode, format: ExportFormat): Block[] {
	const definitions: Notes = new Map();
	const called = new Set<string>();
	const collect = (node: PmNode): void => {
		if (node.type !== "paragraph") {
			node.content?.forEach(collect);
			return;
		}
		const text = paragraphText(node);
		const label = definedNote(text);
		if (label === null) {
			for (const [call] of text.matchAll(CALLS)) called.add(call);
		} else if (!definitions.has(label)) {
			definitions.set(label, node);
		}
	};
	collect(doc);
	// Une définition en double ou sans appel disparaîtrait : elle reste visible.
	const notes: Notes = new Map(
		[...definitions].filter(([label]) => called.has(label)),
	);
	return convertBlocks(doc.content ?? [], notes, format);
}

function convertBlocks(
	nodes: PmNode[],
	notes: Notes,
	format: ExportFormat,
): Block[] {
	return nodes.flatMap((node): Block[] => {
		switch (node.type) {
			case "paragraph": {
				const label = definedNote(paragraphText(node));
				if (label && notes.get(label) === node) return [];
				const inlines = convertInlines(
					node.content ?? [],
					label === null ? notes : null,
				);
				return inlines.length > 0 ? [{ t: "Para", c: inlines }] : [];
			}
			case "blockquote": {
				const blocks = convertBlocks(node.content ?? [], notes, format);
				return blocks.length > 0 ? [{ t: "BlockQuote", c: blocks }] : [];
			}
			case "horizontalRule":
				return [sceneBreak(format)];
			default:
				throw new Error(`Nœud ProseMirror inconnu : ${node.type}`);
		}
	});
}

/** Mises en forme, de la plus large à la plus étroite quand elles se cumulent. */
type Style = "SmallCaps" | "Strong" | "Emph";
const STYLES: Style[] = ["SmallCaps", "Strong", "Emph"];

const MARK_STYLES: Record<string, Style | undefined> = {
	bold: "Strong",
	italic: "Emph",
};

/** Morceau de paragraphe de même mise en forme. */
type Piece = { styles: ReadonlySet<Style>; inlines: Inline[] };

const SMALL_CAPS = /[{ ]\.smallcaps[ }]/;

/**
 * Contenu d'un paragraphe. skip : caractères à ignorer au début. notes null :
 * les appels restent du texte, comme dans une note, que Pandoc n'imbrique pas.
 */
function convertInlines(
	nodes: PmNode[],
	notes: Notes | null,
	skip = 0,
): Inline[] {
	const text = nodes.map(flatText).join("");

	// Syntaxe à retirer ou à remplacer, et étendue des petites capitales.
	const replaced = new Map<number, { end: number; inlines: Inline[] }>();
	const smallCaps: { start: number; end: number }[] = [];
	const { spans, literals } = findPandocSyntax(text);
	for (const span of spans) {
		const close = literals.find(
			({ start, end }) => end === span.end && end - start > 1,
		);
		if (!close) continue;
		replaced.set(span.start, { end: span.start + 1, inlines: [] });
		replaced.set(close.start, { end: close.end, inlines: [] });
		if (SMALL_CAPS.test(text.slice(close.start, close.end))) {
			smallCaps.push({ start: span.start, end: close.start });
		}
	}
	for (const { 0: call, index } of text.matchAll(CALLS)) {
		const definition = notes?.get(call);
		if (!definition) continue;
		const content = convertInlines(
			definition.content ?? [],
			null,
			call.length + 1,
		);
		replaced.set(index, {
			end: index + call.length,
			inlines: [{ t: "Note", c: [{ t: "Para", c: content }] }],
		});
	}

	const pieces: Piece[] = [];
	let offset = 0;
	let position = skip;
	for (const node of nodes) {
		const source = flatText(node);
		const end = offset + source.length;
		const marks = (node.marks ?? []).flatMap(
			({ type }) => MARK_STYLES[type] ?? [],
		);
		let pending = "";
		let pendingStart = 0;
		const flush = () => {
			if (pending === "") return;
			const isSmallCaps = smallCaps.some(
				(range) => range.start <= pendingStart && pendingStart < range.end,
			);
			pieces.push({
				styles: new Set(isSmallCaps ? [...marks, "SmallCaps"] : marks),
				inlines: plainText(pending),
			});
			pending = "";
		};
		while (position < end) {
			const syntax = replaced.get(position);
			if (syntax) {
				flush();
				if (syntax.inlines.length > 0) {
					pieces.push({ styles: new Set(), inlines: syntax.inlines });
				}
				position = syntax.end;
			} else if (node.type === "hardBreak") {
				pieces.push({ styles: new Set(marks), inlines: [{ t: "LineBreak" }] });
				position++;
			} else {
				if (pending === "") pendingStart = position;
				pending += source[position - offset];
				position++;
			}
		}
		flush();
		offset = end;
	}
	return trimSpaces(nest(pieces));
}

/** Imbrique les mises en forme, chacune sur la plus longue suite possible. */
function nest(pieces: Piece[], [style, ...others] = STYLES): Inline[] {
	if (!style) return pieces.flatMap(({ inlines }) => inlines);
	const result: Inline[] = [];
	for (let start = 0; start < pieces.length; ) {
		const isStyled = pieces[start].styles.has(style);
		let end = start + 1;
		while (end < pieces.length && pieces[end].styles.has(style) === isStyled) {
			end++;
		}
		const inlines = nest(pieces.slice(start, end), others);
		result.push(...(isStyled ? [{ t: style, c: inlines }] : inlines));
		start = end;
	}
	return result;
}

/** Retire l'espace laissée au bord par la syntaxe (« [^1]: texte »). */
function trimSpaces(inlines: Inline[]): Inline[] {
	const isText = ({ t }: Inline) => t !== "Space";
	return inlines.slice(
		Math.max(inlines.findIndex(isText), 0),
		inlines.findLastIndex(isText) + 1,
	);
}

/**
 * Texte sans aucune interprétation. Seule l'espace ordinaire est à part, comme
 * Pandoc l'attend ; les espaces insécables restent dans le texte.
 */
function plainText(text: string): Inline[] {
	return text
		.toWellFormed()
		.replace(/[\t\r\n]/g, " ")
		.replace(INVALID_XML, "")
		.split(/( )/)
		.filter((part) => part !== "")
		.map((part) => (part === " " ? { t: "Space" } : { t: "Str", c: part }));
}

// Caractères interdits dans un fichier XML, donc dans un DOCX ou un EPUB.
// biome-ignore lint/suspicious/noControlCharactersInRegex: c'est leur liste
const INVALID_XML = /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g;
