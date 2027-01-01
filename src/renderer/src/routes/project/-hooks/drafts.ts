import { docToMarkdown } from "@shared/markdown";
import type { Node } from "@tiptap/pm/model";
import * as z from "zod";

/** Copie d'un document modifié que Passage n'a pas pu écrire dans son fichier. */
export type Draft = {
	id: string;
	/** Chemin du document, relatif à la racine du projet. */
	path: string;
	/** Texte enregistré sur lequel reposaient les modifications (Markdown). */
	base: string;
	/** Texte de l'éditeur (Markdown). */
	text: string;
	/** Date d'écriture du brouillon (ISO 8601). */
	date: string;
};

// Le fichier a pu être abîmé ou modifié : le chemin ne doit désigner qu'un
// document du projet. Le main refuse aussi tout chemin qui sort de la racine.
const documentPath = z
	.string()
	.regex(/^[^/\\][^\\]*\.md$/i)
	.refine((path) =>
		path
			.split("/")
			.every(
				(name) =>
					!["..", ".git", ".passage"].includes(name.trim().toLowerCase()),
			),
	);

const draftSchema = z.object({
	version: z.literal(1),
	path: documentPath,
	base: z.string(),
	text: z.string(),
	date: z.iso.datetime(),
});

// Brouillons de cette session, par chemin de document. Ceux d'une session
// précédente n'y entrent qu'une fois restaurés : tant que l'utilisateur n'a pas
// choisi, ils ne sont ni remplacés ni supprimés.
const drafts = new Map<string, { id: string; content: string }>();

/** Écrit ou met à jour le brouillon d'un document. Ne lève jamais d'erreur. */
export async function writeDraft(
	path: string,
	{ doc, saved }: { doc: Node; saved: Node },
): Promise<void> {
	const base = docToMarkdown(saved.toJSON());
	const text = docToMarkdown(doc.toJSON());
	const content = JSON.stringify([base, text]);
	const current = drafts.get(path);
	if (current?.content === content) return;

	const draft = { id: current?.id ?? crypto.randomUUID(), content: "" };
	drafts.set(path, draft);
	try {
		await window.api.projectFs.writeDraft(
			draft.id,
			JSON.stringify({
				version: 1,
				path,
				base,
				text,
				date: new Date().toISOString(),
			} satisfies z.input<typeof draftSchema>),
		);
		// Seulement une fois écrit : un échec sera retenté.
		draft.content = content;
	} catch (error) {
		console.error(error);
	}
}

/** Supprime le brouillon d'un document, s'il en a un. Ne lève jamais d'erreur. */
export async function removeDraft(path: string): Promise<void> {
	const draft = drafts.get(path);
	if (!draft) return;
	try {
		await window.api.projectFs.removeDraft(draft.id);
		drafts.delete(path);
	} catch (error) {
		console.error(error);
	}
}

export async function removeAllDrafts(): Promise<void> {
	await Promise.all([...drafts.keys()].map(removeDraft));
}

/** Oublie les brouillons de la session, sans toucher au disque. */
export function resetDrafts(): void {
	drafts.clear();
}

/** Rattache à un document le brouillon qui vient d'y être restauré. */
export function adoptDraft({ id, path }: Draft): void {
	drafts.set(path, { id, content: "" });
}

/**
 * Brouillons laissés par les sessions précédentes, du plus récent au plus
 * ancien. Un brouillon illisible est ignoré, et laissé sur le disque.
 */
export async function listDrafts(): Promise<Draft[]> {
	const files = await window.api.projectFs.listDrafts();
	const ownIds = new Set([...drafts.values()].map(({ id }) => id));
	return files
		.filter(({ id }) => !ownIds.has(id))
		.flatMap(({ id, content }): Draft[] => {
			try {
				return [{ id, ...draftSchema.parse(JSON.parse(content)) }];
			} catch (error) {
				console.error(`Brouillon ${id} illisible`, error);
				return [];
			}
		})
		.sort((a, b) => b.date.localeCompare(a.date));
}
