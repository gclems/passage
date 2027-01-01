import { noteReference } from "@shared/document-fields";

import type { NoteCategory } from "@/routes/project/-hooks/use-notes";

export type PovNote = {
	filePath: string;
	title: string;
	/** null : la note ne peut pas être désignée, ou pas sans ambiguïté. */
	reference: string | null;
};

export type PovCategory = { name: string; title: string; notes: PovNote[] };

/** Dossiers de la catégorie des personnages, dans le modèle ou créée à la main. */
const CHARACTERS = ["characters", "chars", "personnages"];

/**
 * Notes à proposer comme point de vue : les personnages ou, s'il n'y en a pas,
 * toutes les notes. Une catégorie sans note n'est pas montrée.
 */
export function povCategories(categories: NoteCategory[]): PovCategory[] {
	const all = categories
		.filter(({ notes }) => notes.length > 0)
		.map(({ name, title, notes }) => {
			const taken = new Set<string>();
			return {
				name,
				title,
				notes: notes.map(({ filePath, title, id }) => {
					let reference = noteReference(name, id);
					if (reference !== null && taken.has(reference)) reference = null;
					if (reference !== null) taken.add(reference);
					return { filePath, title, reference };
				}),
			};
		});
	const characters = all.filter(({ name }) =>
		CHARACTERS.includes(name.toLowerCase()),
	);
	return characters.length > 0 ? characters : all;
}

/** Note désignée par une référence, dans n'importe quelle catégorie. */
export function findPovNote(
	categories: NoteCategory[],
	reference: string,
): { title: string } | undefined {
	return categories
		.flatMap(({ name, notes }) => notes.map((note) => ({ name, note })))
		.find(({ name, note }) => noteReference(name, note.id) === reference)?.note;
}
