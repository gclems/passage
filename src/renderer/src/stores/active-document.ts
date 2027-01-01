import { create } from "zustand";

type ActiveDocumentState = {
	/** Chemin du fichier ouvert dans l'éditeur, null : aucun document. */
	activeDocument: string | null;
	setActiveDocument: (activeDocument: string | null) => void;
	reset: () => void;
};

const useActiveDocumentStore = create<ActiveDocumentState>()((set) => ({
	activeDocument: null,
	setActiveDocument: (activeDocument) => set({ activeDocument }),
	reset: () => set({ activeDocument: null }),
}));

export { useActiveDocumentStore };
