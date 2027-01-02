import { isMap, isScalar, parse, parseDocument } from "yaml";
import * as z from "zod";

import { normalizeLanguage } from "./language";
import { readYamlList, setYamlText } from "./yaml-text";

// Ces fichiers peuvent être édités à la main : une valeur absente ou mal formée
// prend sa valeur par défaut, sans faire perdre le reste. Seul un YAML
// syntaxiquement invalide lève une erreur.

const text = z.string().catch("");

/** Liste dont les éléments refusés par le schéma sont ignorés. */
function tolerantList<T extends z.ZodType>(item: T) {
	return z
		.array(z.unknown())
		.catch([])
		.transform((list) =>
			list.flatMap((value): z.output<T>[] => {
				const result = item.safeParse(value);
				return result.success ? [result.data] : [];
			}),
		);
}

/** Objet dont toutes les clés ont une valeur par défaut, même si ce n'en est pas un. */
function tolerantObject<T extends z.ZodRawShape>(shape: T) {
	return z.preprocess(
		(value) =>
			value && typeof value === "object" && !Array.isArray(value) ? value : {},
		z.object(shape),
	);
}

/** Statuts d'un document quand le projet n'en donne pas. */
export const DEFAULT_STATUSES = ["draft", "revised", "final"] as const;

const projectConfig = tolerantObject({
	title: text,
	/** Langue du texte (BCP 47), null si absente ou invalide. */
	language: z.unknown().optional().transform(normalizeLanguage),
	/** Auteurs, dans l'ordre : une liste, ou un seul nom. */
	authors: z
		.preprocess(
			(value) => (typeof value === "string" ? [value] : value),
			tolerantList(z.string()),
		)
		.transform((names) => names.map((name) => name.trim()).filter(Boolean)),
	/** Statuts proposés pour les documents, dans l'ordre. */
	statuses: tolerantList(z.string()).transform((list) => {
		const statuses = [...new Set(list.map((name) => name.trim()))].filter(
			Boolean,
		);
		return statuses.length > 0 ? statuses : [...DEFAULT_STATUSES];
	}),
});

// name : ancien nom de title.
const noteCategoryConfig = tolerantObject({ title: text, name: text });

const titledConfig = tolerantObject({ title: text });

export type ProjectConfig = z.output<typeof projectConfig> & {
	/** Tomes dans l'ordre, par nom de dossier dans books/. */
	books: string[];
};

/** Fichier d'entrée du projet (.passage). */
export function parseProjectConfig(content: string): ProjectConfig {
	return {
		...projectConfig.parse(parse(content)),
		// « - 01 » est un nombre pour YAML, mais bien un nom de dossier.
		books: readYamlList(content, "books"),
	};
}

/**
 * Change la langue du texte dans le contenu d'un fichier .passage, dont le
 * reste est gardé au caractère près. Lève une erreur si le YAML est invalide.
 */
export function setProjectLanguage(content: string, language: string): string {
	return setYamlText(content, "language", language);
}

/** Titre d'une catégorie de notes (config.yaml), "" si absent. */
export function parseNoteCategoryTitle(content: string): string {
	const { title, name } = noteCategoryConfig.parse(parse(content));
	return title || name;
}

/**
 * Change le titre d'une catégorie de notes dans son config.yaml, dont le reste
 * est gardé au caractère près. L'ancienne clé name devient title, ou prend la
 * même valeur si les deux existent. Lève une erreur si le YAML est invalide.
 */
export function setNoteCategoryTitle(content: string, title: string): string {
	const doc = parseDocument(content);
	if (doc.errors.length > 0) throw doc.errors[0];
	const pairs = isMap(doc.contents) ? doc.contents.items : [];
	const find = (name: string) =>
		pairs.find(({ key }) => isScalar(key) && key.value === name);
	const name = find("name");
	let written = content;
	if (isScalar(name?.key) && isScalar(name.value)) {
		const { range } = name.key;
		if (typeof name.value.value === "string") {
			if (find("title")) written = setYamlText(content, "name", title);
			else if (range) {
				written = `${content.slice(0, range[0])}title${content.slice(range[1])}`;
			}
		}
	}
	return setYamlText(written, "title", title);
}

/**
 * Version du format d'un projet (clé format du fichier .passage), null si elle
 * est absente ou invalide. Lue même si le reste du YAML est mal formé.
 */
export function parseProjectFormat(content: string): number | null {
	const { contents } = parseDocument(content);
	const format = isMap(contents) ? contents.get("format") : null;
	return typeof format === "number" ? format : null;
}

/** Clé title de n'importe quel fichier YAML du projet, "" si absente. */
export function parseConfigTitle(content: string): string {
	return titledConfig.parse(parse(content)).title;
}
