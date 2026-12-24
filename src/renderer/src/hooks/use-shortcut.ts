import { useEffect, useEffectEvent } from "react";

import { useIsMac } from "@/hooks/use-is-mac";

type Shortcut = {
	/** `KeyboardEvent.code` de la touche, ex. "KeyN" */
	code: string;
	/** ⌘ sur macOS, Ctrl ailleurs */
	mod?: boolean;
	shift?: boolean;
	alt?: boolean;
};

function useShortcut(
	{ code, mod = false, shift = false, alt = false }: Shortcut,
	handler: (event: KeyboardEvent) => void,
) {
	const isMac = useIsMac();
	const onShortcut = useEffectEvent(handler);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			// Déjà traité plus bas, ex. ⌘B (gras) dans l'éditeur.
			if (event.defaultPrevented) return;
			const modPressed = isMac ? event.metaKey : event.ctrlKey;
			if (
				event.code !== code ||
				modPressed !== mod ||
				event.shiftKey !== shift ||
				event.altKey !== alt
			)
				return;

			event.preventDefault();
			onShortcut(event);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [isMac, code, mod, shift, alt]);
}

/** Libellé du raccourci pour la plateforme courante : « ⌘+⇧+B » sur macOS, « Ctrl+Shift+B » ailleurs. */
function useShortcutLabel({
	code,
	mod = false,
	shift = false,
	alt = false,
}: Shortcut): string {
	const isMac = useIsMac();
	const key = code.replace(/^(Key|Digit)/, "");

	return [
		mod && (isMac ? "⌘" : "Ctrl"),
		shift && (isMac ? "⇧" : "Shift"),
		alt && (isMac ? "⌥" : "Alt"),
		key,
	]
		.filter(Boolean)
		.join("+");
}

export type { Shortcut };
export { useShortcut, useShortcutLabel };
