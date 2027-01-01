import { useEffect } from "react";

import { projectFsErrorCode } from "@shared/project-fs-error";

import { closeDocuments } from "@/routes/project/-hooks/save-documents";
import { useActiveBookStore } from "@/stores/active-book";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useProjectTreeStore } from "@/stores/project-tree";
import { useSearchStore } from "@/stores/search";

/**
 * Ouvre le projet (fichier .passage) côté main et garde son arborescence à
 * jour dans useProjectTreeStore. Les mutations passent par window.api.projectFs :
 * le main renvoie l'arbre après chaque changement sur le disque.
 */
export function useProjectFs(projectFile: string): void {
	useEffect(() => {
		const { setTree, setError, reset } = useProjectTreeStore.getState();
		let cancelled = false;

		// Abonné avant l'ouverture : aucun changement ne passe entre les deux.
		const unsubscribe = window.api.projectFs.onChange((tree) => {
			if (!cancelled) setTree(tree);
		});
		window.api.projectFs.open(projectFile).then(
			(tree) => {
				if (!cancelled) setTree(tree);
			},
			(error: unknown) => {
				console.error(error);
				if (!cancelled) setError(projectFsErrorCode(error));
			},
		);

		return () => {
			cancelled = true;
			unsubscribe();
			window.api.projectFs.close();
			reset();
			useActiveBookStore.getState().reset();
			useActiveDocumentStore.getState().reset();
			useSearchStore.getState().reset();
			closeDocuments();
		};
	}, [projectFile]);
}
