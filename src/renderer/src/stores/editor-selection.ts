import { create } from "zustand";

type EditorSelectionState = { from: number; to: number };

/** Positions de la sélection dans le document affiché. */
const useEditorSelectionStore = create<EditorSelectionState>()(() => ({
	from: 0,
	to: 0,
}));

export { useEditorSelectionStore };
