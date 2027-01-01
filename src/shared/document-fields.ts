import { isMap, isSeq } from "yaml";

import {
	editFrontMatter,
	type MarkdownFile,
	parseMarkdown,
} from "./markdown/front-matter";
import { foldText } from "./text-search";
import {
	addToYamlList,
	removeFromYamlList,
	resolveNode,
	scalarText,
	setYamlText,
} from "./yaml-text";

// Métadonnées d'un document du manuscrit, dans son en-tête (SPEC §5.1).

export const DOCUMENT_TYPES = ["part", "chapter", "scene", "text"] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Ordre des clés dans l'en-tête. */
const KEYS = ["title", "type", "status", "pov", "summary", "labels"];

const TEXT_FIELDS = ["type", "status", "pov", "summary"] as const;

export type TextField = (typeof TEXT_FIELDS)[number];

/** Textes vides s'ils sont absents. */
export type DocumentFields = Record<TextField, string> & {
	labels: string[];
	/** Champs dont la valeur n'est ni un texte ni, pour labels, une liste. */
	unreadable: (TextField | "labels")[];
};

/** Type affiché : un type absent ou inconnu est traité comme un chapitre. */
export function toDocumentType(type: unknown): DocumentType {
	return DOCUMENT_TYPES.find((known) => known === type) ?? "chapter";
}

/** Lit les métadonnées, null si l'en-tête est invalide. */
export function readDocumentFields(
	meta: MarkdownFile["meta"],
): DocumentFields | null {
	if (meta.errors.length > 0) return null;
	if (meta.contents !== null && !isMap(meta.contents)) return null;
	const fields: DocumentFields = {
		type: "",
		status: "",
		pov: "",
		summary: "",
		labels: [],
		unreadable: [],
	};
	for (const key of TEXT_FIELDS) {
		const node = resolveNode(meta, meta.get(key, true));
		if (isMap(node) || isSeq(node)) fields.unreadable.push(key);
		else fields[key] = scalarText(meta, node) ?? "";
	}
	fields.summary = cleanSummary(fields.summary);

	const labels = meta.get("labels", true);
	const list = resolveNode(meta, labels);
	// Une liste définie ailleurs (*nom) ne peut pas être modifiée ici.
	if (isMap(list) || (isSeq(list) && list !== labels)) {
		fields.unreadable.push("labels");
	}
	const items = isSeq(list) ? list.items : [list];
	const texts = items.map((item) => scalarText(meta, item) ?? "");
	fields.labels = [...new Set(texts.filter((label) => label.trim() !== ""))];
	return fields;
}

/** Résumé tel qu'il est écrit : sans espaces ni lignes vides en bordure. */
export function cleanSummary(text: string): string {
	return text
		.replace(/\r\n?/g, "\n")
		.replace(/[^\P{Cc}\n\t]/gu, "")
		.trim();
}

/**
 * Change un champ texte dans le contenu d'un fichier, dont le reste est gardé
 * au caractère près. Vide, le champ est retiré. Lève une erreur si l'en-tête
 * est invalide, comme les deux fonctions suivantes.
 */
export function setDocumentField(
	content: string,
	field: TextField,
	value: string,
): string {
	return editFrontMatter(content, (source, eol) =>
		setYamlText(source, field, value === "" ? null : value, {
			eol,
			order: KEYS,
		}),
	);
}

/** Ajoute une étiquette à la fin, sauf si le document l'a déjà. */
export function addDocumentLabel(content: string, label: string): string {
	const fields = readDocumentFields(parseMarkdown(content).meta);
	if (fields && hasLabel(fields.labels, label)) return content;
	return editFrontMatter(content, (source, eol) =>
		addToYamlList(source, "labels", label, { eol, order: KEYS }),
	);
}

export function removeDocumentLabel(content: string, label: string): string {
	return editFrontMatter(content, (source, eol) =>
		removeFromYamlList(source, "labels", label, eol),
	);
}

/** true si la liste contient l'étiquette, à la casse et aux accents près. */
export function hasLabel(labels: string[], label: string): boolean {
	const key = labelKey(label);
	return labels.some((other) => labelKey(other) === key);
}

function labelKey(label: string): string {
	return foldText(label, { exact: false, syntax: false }).text;
}

/**
 * Référence d'une note, à écrire dans pov (SPEC §7) : « <catégorie>.<id> ».
 * null si son id est absent, ou ne peut pas servir dans une référence.
 */
export function noteReference(category: string, id: string): string | null {
	return /^[\p{L}\p{N}]+(?:[-_]+[\p{L}\p{N}]+)*$/u.test(id)
		? `${category}.${id}`
		: null;
}
