import { isDialogOpen } from "@/hooks/is-dialog-open";
import { useShortcut } from "@/hooks/use-shortcut";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

/** Recherche dans tout le projet. */
const SEARCH_SHORTCUT = { code: "KeyF", mod: true, shift: true };

function useWorkspaceShortcuts() {
	const toggleProjectBar = useLayoutStore((state) => state.toggleProjectBar);
	const toggleToolBar = useLayoutStore((state) => state.toggleToolBar);

	// En mode concentration, les barres sont masquées : rien ne montrerait
	// qu'elles changent.
	function toggleBar(toggle: () => void): void {
		if (!useFocusModeStore.getState().enabled) toggle();
	}
	useShortcut({ code: "KeyB", mod: true }, () => toggleBar(toggleProjectBar));
	useShortcut({ code: "KeyB", mod: true, shift: true }, () =>
		toggleBar(toggleToolBar),
	);

	function search(scope: "project" | "document"): void {
		if (isDialogOpen()) return;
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
