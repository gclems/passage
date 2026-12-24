import { parse } from "yaml";
import * as z from "zod";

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

export type ManuscriptEntry = {
	/** Fichier .md, relatif au dossier du tome. */
	file: string;
	children: ManuscriptEntry[];
};

// Un fichier (« chapter1.md ») ou un fichier et ses enfants (« chapter1.md: [...] »).
const manuscriptEntry: z.ZodType<ManuscriptEntry> = z.union([
	z.string().transform((file) => ({ file, children: [] })),
	z.record(z.string(), z.unknown()).transform((entry, ctx) => {
		const [first] = Object.entries(entry);
		if (!first) {
			ctx.addIssue({ code: "custom", message: "Élément vide" });
			return z.NEVER;
		}
		const [file, children] = first;
		return { file, children: tolerantList(manuscriptEntry).parse(children) };
	}),
]);

const projectConfig = tolerantObject({
	title: text,
	/** Tomes dans l'ordre, par nom de dossier dans books/. */
	books: tolerantList(z.string()),
});

const manuscriptConfig = tolerantObject({
	title: text,
	structuration: tolerantList(manuscriptEntry),
});

const noteCategoryConfig = tolerantObject({ name: text });

const titledConfig = tolerantObject({ title: text });

export type ProjectConfig = z.output<typeof projectConfig>;

/** Fichier d'entrée du projet (.passage). */
export function parseProjectConfig(content: string): ProjectConfig {
	return projectConfig.parse(parse(content));
}

/** Structure d'un tome (manuscript.yaml). */
export function parseManuscriptConfig(
	content: string,
): z.output<typeof manuscriptConfig> {
	return manuscriptConfig.parse(parse(content));
}

/** Configuration d'une catégorie de notes (config.yaml). */
export function parseNoteCategoryConfig(
	content: string,
): z.output<typeof noteCategoryConfig> {
	return noteCategoryConfig.parse(parse(content));
}

/** Clé title de n'importe quel fichier YAML du projet, "" si absente. */
export function parseConfigTitle(content: string): string {
	return titledConfig.parse(parse(content)).title;
}
