import type { TextCount } from "@shared/text-count";
import { create } from "zustand";

type SelectionCountState = {
	/** Compte du texte sélectionné dans l'éditeur, null : aucun texte. */
	selectionCount: TextCount | null;
	setSelectionCount: (selectionCount: TextCount | null) => void;
};

const useSelectionCountStore = create<SelectionCountState>()((set) => ({
	selectionCount: null,
	setSelectionCount: (selectionCount) => set({ selectionCount }),
}));

export { useSelectionCountStore };
