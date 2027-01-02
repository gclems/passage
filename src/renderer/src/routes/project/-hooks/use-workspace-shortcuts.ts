import { isDialogOpen } from "@/hooks/is-dialog-open";
import { useShortcut } from "@/hooks/use-shortcut";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

/** Recherche dans tout le projet. */
const SEARCH_SHORTCUT = { code: "KeyF", mod: true, shift: true };

function useWorkspaceShortcuts() {
	useShortcut({ code: "KeyB", mod: true }, () => bars().toggleProjectBar());
	useShortcut({ code: "KeyB", mod: true, shift: true }, () =>
		bars().toggleToolBar(),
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

/** Les barres telles qu'on les voit : le mode concentration a les siennes. */
function bars() {
	const focusMode = useFocusModeStore.getState();
	return focusMode.enabled ? focusMode : useLayoutStore.getState();
}

export { bars, SEARCH_SHORTCUT, useWorkspaceShortcuts };
