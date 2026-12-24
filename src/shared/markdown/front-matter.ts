import { type Document, parseDocument } from "yaml";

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
