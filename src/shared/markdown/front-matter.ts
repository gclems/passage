import { type Document, parseDocument } from "yaml";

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
	// Sans limite de largeur : un long résumé reste tel qu'il a été écrit.
	// Une ligne vide sépare toujours le front matter du texte (SPEC §5.1).
	const text = body.replace(/^(?:[ \t]*\r?\n)+/, "");
	return `---\n${meta.toString({ lineWidth: 0 })}---\n${text === "" ? "" : `\n${text}`}`;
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
 * Modifie l'en-tête d'un fichier Markdown, créé si besoin. edit reçoit son YAML
 * et la fin de ligne du fichier. Le corps est gardé au caractère près.
 */
export function editFrontMatter(
	content: string,
	edit: (source: string, eol: string) => string,
): string {
	const eol = /\r?\n/.exec(content)?.[0] ?? "\n";
	const match = content.match(FRONT_MATTER);
	const source = match?.[1] ?? "";
	const edited = edit(source, eol);
	if (edited === source) return content;

	const ended = edited === "" || edited.endsWith("\n") ? edited : edited + eol;
	if (!match) return `---${eol}${ended}---${eol}${eol}${content}`;
	const header = match[0];
	const start = header.indexOf("\n") + 1;
	// Sans la fin de ligne qui suit l'ancien YAML, déjà dans ended.
	const end =
		match[1] === undefined
			? start
			: header.indexOf("\n", start + source.length) + 1;
	return (
		header.slice(0, start) +
		ended +
		header.slice(end) +
		content.slice(header.length)
	);
}

/**
 * Change le titre d'un fichier Markdown. Le reste, en-tête et corps, est gardé
 * au caractère près. Lève une erreur si l'en-tête est un YAML invalide.
 */
export function setDocumentTitle(content: string, title: string): string {
	return editFrontMatter(content, (source, eol) =>
		setYamlText(source, "title", title, { eol }),
	);
}
