import { visit } from "yaml";

import {
	type DocumentFields,
	readDocumentFields,
	type TextField,
} from "./document-fields";
import { documentTitle, parseMarkdown } from "./markdown/front-matter";
import { compareTexts, type Row } from "./text-diff";

export type FieldChange = {
	field: "title" | TextField | "labels";
	/** Vide si le champ est absent. */
	before: string;
	after: string;
};

export type DocumentComparison = {
	rows: Row[];
	/** Changements du titre et de la fiche. */
	fields: FieldChange[];
	/** L'en-tête a aussi changé d'une façon que fields ne dit pas. */
	hasOtherFields: boolean;
	/**
	 * Le texte se lit pareil, mais n'est pas écrit pareil dans le fichier
	 * (retours à la ligne, lignes vides…).
	 */
	isOnlyWrittenDifferently: boolean;
};

const FIELDS = ["type", "status", "pov", "summary"] as const;

/** Compare deux textes sans en-tête. */
export function compareBodies(
	before: string,
	after: string,
): DocumentComparison {
	const rows = compareTexts(before, after);
	return {
		rows,
		fields: [],
		hasOtherFields: false,
		// Les lignes vides du début séparent l'en-tête du texte.
		isOnlyWrittenDifferently:
			rows.every(({ kind }) => kind === "same") &&
			before.replace(/^\s*\n/, "") !== after.replace(/^\s*\n/, ""),
	};
}

/** Compare deux contenus de fichier d'un même document, en-tête compris. */
export function compareDocuments(
	path: string,
	before: string,
	after: string,
): DocumentComparison {
	const a = parseMarkdown(before);
	const b = parseMarkdown(after);
	// Une saisie non enregistrée est en LF, même si le fichier est en CRLF.
	const headers = [
		before.slice(0, before.length - a.body.length),
		after.slice(0, after.length - b.body.length),
	].map((header) => header.replaceAll("\r\n", "\n"));
	return {
		...compareBodies(a.body, b.body),
		...(headers[0] === headers[1]
			? null
			: compareHeaders(path, a.meta, b.meta)),
	};
}

type Meta = ReturnType<typeof parseMarkdown>["meta"];

function compareHeaders(
	path: string,
	before: Meta,
	after: Meta,
): Pick<DocumentComparison, "fields" | "hasOtherFields"> {
	const a = readDocumentFields(before);
	const b = readDocumentFields(after);
	// En-tête invalide : on ne sait pas dire ce qui y a changé.
	if (!a || !b) return { fields: [], hasOtherFields: true };

	const fields: FieldChange[] = [];
	const add = (
		field: FieldChange["field"],
		before: string,
		after: string,
	): void => {
		if (before !== after) fields.push({ field, before, after });
	};
	add("title", documentTitle(path, before), documentTitle(path, after));
	for (const field of FIELDS) add(field, a[field], b[field]);
	const labels = (fields: DocumentFields) => fields.labels.join(", ");
	add("labels", labels(a), labels(b));

	const shown = fields.map(({ field }) => field);
	const hasOtherFields =
		fields.length === 0 ||
		commentsOf(before) !== commentsOf(after) ||
		otherFields(before, shown) !== otherFields(after, shown);
	return { fields, hasOtherFields };
}

/** Lignes de commentaire de l'en-tête, où qu'elles soient. */
function commentsOf(meta: Meta): string {
	const comments: (string | null | undefined)[] = [
		meta.commentBefore,
		meta.comment,
	];
	visit(meta, {
		Node: (_, { commentBefore, comment }) => {
			comments.push(commentBefore, comment);
		},
	});
	return comments
		.flatMap((comment) => comment?.split(/\r?\n/) ?? [])
		.map((line) => line.trim())
		.filter(Boolean)
		.sort()
		.join("\n");
}

/** Reste de l'en-tête, sans les champs donnés. */
function otherFields(meta: Meta, shown: string[]): string {
	try {
		const fields = meta.toJS() as Record<string, unknown> | null;
		return JSON.stringify(
			Object.entries(fields ?? {}).filter(([key]) => !shown.includes(key)),
		);
	} catch {
		// Trop de références YAML, par exemple : comparé tel qu'il est écrit.
		return String(meta);
	}
}
