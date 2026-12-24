import { useCallback, useEffect, useRef } from "react";

import { useBlocker } from "@tanstack/react-router";

import { useSaveDocuments } from "@/routes/project/-hooks/use-save-documents";
import { hasUnsaved, useHasUnsaved } from "@/stores/open-documents";

/**
 * Propose d'enregistrer les documents modifiés avant de quitter le projet :
 * retour à l'accueil, ouverture d'un autre projet, fermeture de la fenêtre ou
 * de l'application.
 */
export function useUnsavedGuard(): void {
	const save = useSaveDocuments();
	const unsaved = useHasUnsaved();
	const pending = useRef<Promise<boolean> | null>(null);

	/** true si on peut quitter le projet. */
	const confirmLeave = useCallback((): Promise<boolean> => {
		// Une seule question à la fois, même si on demande deux fois à quitter.
		pending.current ??= (async () => {
			if (!hasUnsaved()) return true;
			const choice = await window.api.askUnsaved();
			if (choice === "save") return save();
			return choice === "discard";
		})().finally(() => {
			pending.current = null;
		});
		return pending.current;
	}, [save]);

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
