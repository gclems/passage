import { useCallback } from "react";

import { isProjectFile } from "@shared/project";
import { type ProjectConfig, parseProjectConfig } from "@shared/project-config";

import { useAsyncValue } from "@/hooks/use-async-value";
import { useProjectTreeStore } from "@/stores/project-tree";

/**
 * Contenu du fichier .passage du projet ouvert, relu à chaque nouvel arbre.
 * null tant qu'il n'est pas lu, ou s'il est illisible.
 */
export function useProject(): ProjectConfig | null {
	const tree = useProjectTreeStore((state) => state.tree);

	const load = useCallback(async () => {
		const entry = tree?.children.find(
			(node) => node.kind === "file" && isProjectFile(node.name),
		);
		if (!entry) return null;
		return parseProjectConfig(await window.api.projectFs.readFile(entry.path));
	}, [tree]);

	return useAsyncValue<ProjectConfig | null>(load, null);
}
