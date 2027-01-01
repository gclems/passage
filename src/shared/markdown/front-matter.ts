import { type Document, parseDocument, stringify } from "yaml";

import { setYamlText } from "../yaml-text";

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

	const body = content.slice(match[0].length);
	const header = match[0];
	const source = match[1];
	if (source === undefined) {
		return header.replace("\n", () => `\n${line}${eol}`) + body;
	}
	const start = header.indexOf("\n") + 1;
	return (
		header.slice(0, start) +
		setYamlText(source, "title", title, eol) +
		header.slice(start + source.length) +
		body
	);
}
