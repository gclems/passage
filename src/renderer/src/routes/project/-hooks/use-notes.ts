import { useEffect, useState } from "react";

import { documentTitle, parseMarkdown } from "@shared/markdown";
import { NOTE_CATEGORY_FILE, NOTES_DIRECTORY } from "@shared/project";
import { parse } from "yaml";

import { readString } from "@/routes/project/-hooks/use-project";
import { useProjectTreeStore } from "@/stores/project-tree";

// Le type de la racine est celui de n'importe quel dossier de l'arbre.
type FsDirectory = Awaited<ReturnType<Window["api"]["projectFs"]["readTree"]>>;

export type Note = {
	filePath: string;
	title: string;
};

export type NoteCategory = {
	/** Nom du dossier de la catégorie dans notes/. */
	name: string;
	title: string;
	notes: Note[];
};

async function readNote(filePath: string): Promise<Note> {
	try {
		const { meta } = parseMarkdown(
			await window.api.projectFs.readFile(filePath),
		);
		return { filePath, title: documentTitle(filePath, meta) };
	} catch {
		return { filePath, title: documentTitle(filePath) };
	}
}

async function readCategory(dir: FsDirectory): Promise<NoteCategory> {
	let title = "";
	try {
		// Le fichier peut être édité à la main : on vérifie la forme.
		const config: unknown = parse(
			await window.api.projectFs.readFile(`${dir.path}/${NOTE_CATEGORY_FILE}`),
		);
		title = readString(config, "name");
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
	const [categories, setCategories] = useState<NoteCategory[]>([]);

	useEffect(() => {
		if (!tree) return;
		// Une lecture lente ne doit pas écraser le résultat d'une plus récente.
		let cancelled = false;

		const notesDir = tree.children.find(
			(node) => node.kind === "directory" && node.name === NOTES_DIRECTORY,
		);
		const dirs =
			notesDir?.kind === "directory"
				? notesDir.children.filter(
						(node): node is FsDirectory => node.kind === "directory",
					)
				: [];
		Promise.all(dirs.map(readCategory)).then((categories) => {
			if (!cancelled) setCategories(categories);
		});

		return () => {
			cancelled = true;
		};
	}, [tree]);

	return categories;
}
