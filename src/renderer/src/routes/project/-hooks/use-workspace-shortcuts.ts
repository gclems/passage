import { useShortcut } from "@/hooks/use-shortcut";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

/** Recherche dans tout le projet. */
const SEARCH_SHORTCUT = { code: "KeyF", mod: true, shift: true };

function useWorkspaceShortcuts() {
	const toggleProjectBar = useLayoutStore((state) => state.toggleProjectBar);
	const toggleToolBar = useLayoutStore((state) => state.toggleToolBar);

	useShortcut({ code: "KeyB", mod: true }, toggleProjectBar);
	useShortcut({ code: "KeyB", mod: true, shift: true }, toggleToolBar);

	function search(scope: "project" | "document"): void {
		// Le champ serait derrière la fenêtre de dialogue.
		if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
		useSearchStore.getState().open(scope);
	}
	useShortcut(SEARCH_SHORTCUT, () => search("project"));
	// Sans document affiché, on ne peut chercher que dans le projet.
	useShortcut({ code: "KeyF", mod: true }, () =>
		search(
			useActiveDocumentStore.getState().activeDocument ? "document" : "project",
		),
	);
}

export { SEARCH_SHORTCUT, useWorkspaceShortcuts };
