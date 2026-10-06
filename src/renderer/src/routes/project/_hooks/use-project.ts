import { useEffect, useState } from "react";

import { isProjectFile } from "@shared/project";
import { parse } from "yaml";

import { useProjectTreeStore } from "@/stores/project-tree";

type Project = {
	title: string;
	/** Tomes dans l'ordre, par nom de dossier dans books/. */
	books: string[];
};

/** Valeur d'une clé d'un objet YAML parsé, null si absente. */
function field(config: unknown, key: string): unknown {
	return config && typeof config === "object" && key in config
		? (config as Record<string, unknown>)[key]
		: null;
}

/** Valeur chaîne d'une clé, "" si absente ou d'un autre type. */
export function readString(config: unknown, key: string): string {
	const value = field(config, key);
	return typeof value === "string" ? value : "";
}

/** Chaînes d'une liste YAML, en ignorant les éléments d'un autre type. */
export function readStringList(config: unknown, key: string): string[] {
	const value = field(config, key);
	return Array.isArray(value)
		? value.filter((item): item is string => typeof item === "string")
		: [];
}

/**
 * Contenu du fichier .passage du projet ouvert, relu à chaque nouvel arbre.
 * null tant qu'il n'est pas lu, ou s'il est illisible.
 */
export function useProject(): Project | null {
	const tree = useProjectTreeStore((state) => state.tree);
	const [project, setProject] = useState<Project | null>(null);

	useEffect(() => {
		const entry = tree?.children.find(
			(node) => node.kind === "file" && isProjectFile(node.name),
		);
		if (!entry) {
			setProject(null);
			return;
		}
		// Une lecture lente ne doit pas écraser le résultat d'une plus récente.
		let cancelled = false;

		window.api.projectFs
			.readFile(entry.path)
			.then((content) => {
				// Le fichier peut être édité à la main : on vérifie la forme.
				const config: unknown = parse(content);
				return {
					title: readString(config, "title"),
					books: readStringList(config, "books"),
				};
			})
			.then(
				(project) => {
					if (!cancelled) setProject(project);
				},
				() => {
					if (!cancelled) setProject(null);
				},
			);

		return () => {
			cancelled = true;
		};
	}, [tree]);

	return project;
}
