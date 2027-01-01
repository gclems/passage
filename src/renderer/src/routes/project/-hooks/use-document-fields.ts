import { useEffect } from "react";

import type { DocumentFields } from "@shared/document-fields";

import {
	parseFields,
	reconcileSummary,
	showFields,
} from "@/routes/project/-hooks/document-header";
import { enqueue } from "@/routes/project/-hooks/save-documents";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import { useProjectTreeStore } from "@/stores/project-tree";

/**
 * Métadonnées d'un document affiché, relues à chaque nouvel arbre : null si son
 * en-tête est invalide, undefined tant qu'elles ne sont pas lues.
 */
export function useDocumentFields(
	path: string,
): DocumentFields | null | undefined {
	const tree = useProjectTreeStore((state) => state.tree);
	const current = useDocumentFieldsStore((state) => state.current);

	useEffect(() => {
		if (!tree) return;
		let cancelled = false;
		// Dans la file : ce qu'on lit n'est jamais plus ancien que nos écritures.
		enqueue(async () => {
			if (cancelled) return;
			const content = await window.api.projectFs.readFile(path);
			if (cancelled) return;
			const fields = parseFields(content);
			if (fields) reconcileSummary(path, fields.summary);
			showFields(path, fields);
		}).catch((error) => {
			console.error(error);
			if (!cancelled) useDocumentFieldsStore.getState().reset();
		});
		return () => {
			cancelled = true;
		};
	}, [tree, path]);

	return current?.path === path ? current.fields : undefined;
}
