import { useCallback, useEffect, useRef } from "react";

import { useBlocker } from "@tanstack/react-router";

import { commitLabelInput } from "@/routes/project/-hooks/document-metadata";
import {
	discardDocuments,
	enqueue,
} from "@/routes/project/-hooks/save-documents";
import { useSaveDocuments } from "@/routes/project/-hooks/use-save-documents";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import { hasUnsaved, useHasUnsaved } from "@/stores/open-documents";

/**
 * Enregistre les documents modifiés, et demande quoi faire de ceux qui ne
 * peuvent pas l'être, avant de quitter le projet :
 * retour à l'accueil, ouverture d'un autre projet, fermeture de la fenêtre ou
 * de l'application.
 */
export function useUnsavedGuard(): void {
	const save = useSaveDocuments();
	const autoSave = useSaveDocuments({ auto: true });
	const isPending = useDocumentFieldsStore((state) => state.pending > 0);
	const unsaved = useHasUnsaved() || isPending;
	const pending = useRef<Promise<boolean> | null>(null);

	/** true si on peut quitter le projet. */
	const confirmLeave = useCallback((): Promise<boolean> => {
		// Une seule question à la fois, même si on demande deux fois à quitter.
		pending.current ??= (async () => {
			// En cas d'échec, elle revient dans son champ et compte comme modifiée.
			await commitLabelInput().catch((error) => console.error(error));
			// Une opération déjà demandée s'arrêterait à la fermeture du projet.
			await enqueue(async () => undefined);
			if (!hasUnsaved()) return true;
			await autoSave();
			if (!hasUnsaved()) return true;
			const choice = await window.api.askUnsaved();
			if (choice === "save") return save();
			if (choice === "cancel") return false;
			await discardDocuments();
			return true;
		})().finally(() => {
			pending.current = null;
		});
		return pending.current;
	}, [save, autoSave]);

	useBlocker({
		shouldBlockFn: async ({ current, next }) => {
			const sameProject =
				current.routeId === "/project/" &&
				next.routeId === "/project/" &&
				current.search.path === next.search.path;
			return !sameProject && !(await confirmLeave());
		},
		// La fermeture de la fenêtre passe par le main, ci-dessous.
		enableBeforeUnload: false,
	});

	useEffect(() => {
		window.api.notifyUnsaved(unsaved);
		return () => window.api.notifyUnsaved(false);
	}, [unsaved]);

	useEffect(
		() =>
			window.api.onWindowCloseRequested(() =>
				confirmLeave().catch((error) => {
					console.error(error);
					return false;
				}),
			),
		[confirmLeave],
	);
}
