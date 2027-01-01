import { type Document, isMap, isScalar, parseDocument, stringify } from "yaml";

// Front matter : bloc YAML entre deux « --- » tout en haut du fichier. Tolère
// un BOM, les fins de ligne CRLF et un bloc vide ou sans corps derrière.
const FRONT_MATTER = /^﻿?---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

export interface MarkdownFile {
	/** Métadonnées, modifiables sans perdre commentaires, ordre ni clés inconnues. */
	meta: Document;
	/** Texte visible dans l'éditeur, sans le front matter. */
	body: string;
}

export function parseMarkdown(content: string): MarkdownFile {
	const match = content.match(FRONT_MATTER);
	return {
		meta: parseDocument(match?.[1] ?? ""),
		body: match ? content.slice(match[0].length) : content,
	};
}

export function stringifyMarkdown({ meta, body }: MarkdownFile): string {
	// Sans métadonnées, on n'écrit pas de bloc vide.
	if (meta.contents === null) return body;
	// Une ligne vide sépare toujours le front matter du texte (SPEC §5.1).
	const text = body.replace(/^(?:[ \t]*\r?\n)+/, "");
	return `---\n${meta.toString()}---\n${text === "" ? "" : `\n${text}`}`;
}

/**
 * Titre d'un document : la clé title du front matter, ou à défaut le nom du
 * fichier sans extension.
 */
export function documentTitle(path: string, meta?: Document): string {
	const title = meta?.get("title");
	if (typeof title === "string" && title !== "") return title;
	return path.replace(/^.*\//, "").replace(/\.md$/, "");
}

/**
 * Change le titre d'un fichier Markdown. Le reste, en-tête et corps, est gardé
 * au caractère près. Lève une erreur si l'en-tête est un YAML invalide.
 */
export function setDocumentTitle(content: string, title: string): string {
	const line = stringify({ title }, { lineWidth: 0 }).trimEnd();
	const eol = /\r?\n/.exec(content)?.[0] ?? "\n";
	const match = content.match(FRONT_MATTER);
	if (!match) return `---${eol}${line}${eol}---${eol}${eol}${content}`;

	const { meta, body } = parseMarkdown(content);
	if (meta.errors.length > 0) throw meta.errors[0];
	const header = match[0];
	const source = match[1];
	if (source === undefined) {
		return header.replace("\n", () => `\n${line}${eol}`) + body;
	}
	const start = header.indexOf("\n") + 1;
	const written = spliceTitle(source, meta, line, eol);

	// Forme inattendue (« {title: a} », ancre réutilisée…) : on ne garde pas un
	// remplacement qui changerait autre chose que le titre.
	const expected = meta.clone();
	const isNew = !expected.has("title");
	expected.set("title", title);
	if (isNew && isMap(expected.contents)) {
		expected.contents.items.unshift(...expected.contents.items.splice(-1));
	}
	const actual = parseDocument(written);
	const isExact =
		actual.errors.length === 0 &&
		JSON.stringify(actual) === JSON.stringify(expected);
	return (
		header.slice(0, start) +
		(isExact ? written : expected.toString().trimEnd()) +
		header.slice(start + source.length) +
		body
	);
}

/** Remplace la valeur de title dans le texte YAML, ou ajoute la clé en tête. */
function spliceTitle(
	source: string,
	{ contents }: Document,
	line: string,
	eol: string,
): string {
	const pair = isMap(contents)
		? contents.items.find(({ key }) => isScalar(key) && key.value === "title")
		: undefined;
	const { range } = (pair?.value ?? {}) as { range?: number[] };
	if (!range) return `${line}${eol}${source}`;

	const before = source.slice(0, range[0]);
	const after = source.slice(range[1]);
	// Un bloc « > » ou « | » s'étend jusqu'à la fin de sa dernière ligne.
	const isBlock = source.slice(range[0], range[1]).endsWith("\n");
	return (
		before +
		(/\s$/.test(before) ? "" : " ") +
		line.slice("title: ".length) +
		(isBlock ? eol : after.startsWith("#") ? " " : "") +
		after
	);
}
