import { useEffect } from "react";

import { isDialogOpen } from "@/hooks/is-dialog-open";
import { type Shortcut, useShortcut } from "@/hooks/use-shortcut";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useSearchStore } from "@/stores/search";

// Ni Ctrl+Alt ni chiffre : sur un clavier AZERTY, ils servent à écrire.
const FOCUS_MODE_SHORTCUT: Shortcut = { code: "KeyD", mod: true, shift: true };

/** Mode concentration : raccourci, menu natif, sortie par Échap. */
function useFocusMode(): void {
	const enabled = useFocusModeStore((state) => state.enabled);
	const hasDocument = useActiveDocumentStore(
		(state) => state.activeDocument !== null,
	);

	useShortcut(FOCUS_MODE_SHORTCUT, (event) => {
		if (!event.repeat) toggleFocusMode();
	});
	useEffect(() => window.api.onFocusModeToggle(toggleFocusMode), []);

	useEffect(() => {
		window.api.notifyFocusMode(enabled);
	}, [enabled]);

	// Document supprimé, projet fermé : il n'y a plus de texte où se concentrer.
	useEffect(() => {
		if (!hasDocument) useFocusModeStore.getState().setEnabled(false);
	}, [hasDocument]);
	useEffect(
		() => () => {
			useFocusModeStore.getState().setEnabled(false);
			window.api.notifyFocusMode(false);
		},
		[],
	);

	useEffect(() => {
		if (!enabled) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (canLeaveWith(event)) useFocusModeStore.getState().setEnabled(false);
		};
		// En capture : avant que la touche ne ferme la recherche ou un dialogue,
		// qu'on ne verrait plus ouverts ensuite.
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [enabled]);
}

/** Sans effet derrière un dialogue ou un menu, ou sans document affiché. */
function toggleFocusMode(): void {
	const { enabled, setEnabled } = useFocusModeStore.getState();
	if (isPopupOpen()) return;
	if (!enabled && useActiveDocumentStore.getState().activeDocument === null) {
		return;
	}
	setEnabled(!enabled);
}

/** true si Échap n'a rien d'autre à fermer ou à annuler. */
function canLeaveWith(event: KeyboardEvent): boolean {
	if (event.key !== "Escape" || event.repeat) return false;
	// Échap annule d'abord la saisie d'un clavier à composition.
	if (event.isComposing) return false;
	if (isPopupOpen() || useSearchStore.getState().opened) return false;
	// Ailleurs, comme dans un toast, Échap a son propre effet.
	const { target } = event;
	return (
		target === document.body ||
		(target instanceof Element &&
			target.closest(".tiptap, [data-focus-mode-bar]") !== null)
	);
}

function isPopupOpen(): boolean {
	return isDialogOpen() || document.querySelector('[role="menu"]') !== null;
}

export { canLeaveWith, FOCUS_MODE_SHORTCUT, toggleFocusMode, useFocusMode };
