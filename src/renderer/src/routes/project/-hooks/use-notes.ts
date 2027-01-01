import { useCallback } from "react";

import { documentTitle, parseMarkdown } from "@shared/markdown";
import { NOTE_CATEGORY_FILE, NOTES_DIRECTORY } from "@shared/project";
import { parseNoteCategoryTitle } from "@shared/project-config";

import { useAsyncValue } from "@/hooks/use-async-value";
import { useProjectTreeStore } from "@/stores/project-tree";

// Le type de la racine est celui de n'importe quel dossier de l'arbre.
type FsDirectory = Awaited<ReturnType<Window["api"]["projectFs"]["readTree"]>>;

export type Note = {
	filePath: string;
	title: string;
	/** id de l'en-tête, "" s'il est absent ou illisible. */
	id: string;
	/** Texte du fichier, sans son en-tête. null s'il est illisible. */
	body: string | null;
};

export type NoteCategory = {
	/** Nom du dossier de la catégorie dans notes/. */
	name: string;
	title: string;
	notes: Note[];
};

async function readNote(filePath: string): Promise<Note> {
	try {
		const { meta, body } = parseMarkdown(
			await window.api.projectFs.readFile(filePath),
		);
		return {
			filePath,
			title: documentTitle(filePath, meta),
			id: meta.errors.length > 0 ? "" : String(meta.get("id") ?? ""),
			body,
		};
	} catch {
		return { filePath, title: documentTitle(filePath), id: "", body: null };
	}
}

async function readCategory(dir: FsDirectory): Promise<NoteCategory> {
	let title = "";
	try {
		title = parseNoteCategoryTitle(
			await window.api.projectFs.readFile(`${dir.path}/${NOTE_CATEGORY_FILE}`),
		);
	} catch {
		// config.yaml absent ou illisible : on garde le nom du dossier.
	}
	const files = dir.children.filter(
		(node) => node.kind === "file" && node.name.endsWith(".md"),
	);
	return {
		name: dir.name,
		// Titre de repli : le nom du dossier, si config.yaml n'en donne pas.
		title: title || dir.name,
		notes: await Promise.all(files.map((file) => readNote(file.path))),
	};
}

/**
 * Catégories de notes du projet (sous-dossiers de notes/, dans l'ordre de
 * l'arbre) avec leur titre et leurs fichiers .md. Relues à chaque nouvel arbre.
 */
export function useNotes(): NoteCategory[] {
	const tree = useProjectTreeStore((state) => state.tree);

	const load = useCallback(() => {
		if (!tree) return [];

		const notesDir = tree.children.find(
			(node) => node.kind === "directory" && node.name === NOTES_DIRECTORY,
		);
		const dirs =
			notesDir?.kind === "directory"
				? notesDir.children.filter(
						(node): node is FsDirectory => node.kind === "directory",
					)
				: [];
		return Promise.all(dirs.map(readCategory));
	}, [tree]);

	return useAsyncValue<NoteCategory[]>(load, []);
}
