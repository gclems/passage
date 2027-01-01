import { useEffect } from "react";

import { checkExternalChanges } from "@/routes/project/-hooks/save-documents";
import { useProjectTreeStore } from "@/stores/project-tree";

/**
 * Vérifie les documents modifiés à chaque nouvel arbre : le main en renvoie un
 * à chaque changement sur le disque, contenu des fichiers compris.
 */
export function useExternalChanges(): void {
	const tree = useProjectTreeStore((state) => state.tree);

	useEffect(() => {
		if (tree) checkExternalChanges();
	}, [tree]);

	// Le watcher peut manquer des changements (sous Linux, ceux d'un fichier
	// déjà remplacé par une écriture atomique) : on relit tout au retour dans
	// la fenêtre, après un passage par une autre application.
	useEffect(() => {
		let cancelled = false;
		const refresh = async (): Promise<void> => {
			// Projet pas encore ouvert, ou en erreur.
			if (!useProjectTreeStore.getState().tree) return;
			try {
				const tree = await window.api.projectFs.readTree();
				if (!cancelled) useProjectTreeStore.getState().setTree(tree);
			} catch (error) {
				console.error(error);
			}
		};
		window.addEventListener("focus", refresh);
		return () => {
			cancelled = true;
			window.removeEventListener("focus", refresh);
		};
	}, []);
}
