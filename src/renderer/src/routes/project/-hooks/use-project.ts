import { useCallback } from "react";

import { projectFileName } from "@shared/project";
import { type ProjectConfig, parseProjectConfig } from "@shared/project-config";
import { useSearch } from "@tanstack/react-router";

import { useAsyncValue } from "@/hooks/use-async-value";
import { useProjectTreeStore } from "@/stores/project-tree";

/**
 * Contenu du fichier .passage du projet ouvert, relu à chaque nouvel arbre.
 * null tant qu'il n'est pas lu, ou s'il est illisible.
 */
export function useProject(): ProjectConfig | null {
	const tree = useProjectTreeStore((state) => state.tree);
	const { path } = useSearch({ strict: false });

	const load = useCallback(async () => {
		if (!tree || !path) return null;
		// Celui qu'on a ouvert : il peut y en avoir un autre à côté.
		const file = projectFileName(path);
		return parseProjectConfig(await window.api.projectFs.readFile(file));
	}, [tree, path]);

	return useAsyncValue<ProjectConfig | null>(load, null);
}
