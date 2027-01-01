import type { Direction } from "@shared/manuscript-operations";

/** Action d'une touche sur une ligne. none : touche à nous, mais sans effet. */
export type RowCommand = Direction | "rename" | "open" | "trash" | "none";

const ALT_KEYS: Record<string, RowCommand | undefined> = {
	ArrowUp: "up",
	ArrowDown: "down",
	ArrowRight: "indent",
	ArrowLeft: "outdent",
};

const KEYS: Record<string, RowCommand | undefined> = {
	F2: "rename",
	Enter: "open",
	" ": "open",
	Delete: "trash",
};

type Key = Pick<
	KeyboardEvent,
	"key" | "altKey" | "ctrlKey" | "metaKey" | "repeat"
>;

/** null si la touche n'est pas une commande de ligne. */
export function rowCommand(event: Key): RowCommand | null {
	if (event.ctrlKey || event.metaKey) return null;
	if (event.altKey) return ALT_KEYS[event.key] ?? null;
	const command = KEYS[event.key];
	if (!command) return null;
	// Le focus passe à la ligne suivante après une suppression : une touche
	// maintenue viderait tout le manuscrit.
	return event.repeat ? "none" : command;
}
