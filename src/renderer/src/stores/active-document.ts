import type { SearchQuery } from "@shared/text-search";
import { create } from "zustand";

import type { TextMatch } from "@/routes/project/-components/editor/find-in-node";

/** Résultat de recherche à montrer dans l'éditeur. */
type SearchTarget = {
	query: SearchQuery;
	/** null : résultat dans le titre, à montrer au début du texte. */
	match: TextMatch | null;
	/** true pour donner le focus à l'éditeur. */
	shouldFocus: boolean;
};

type ActiveDocumentState = {
	/** Chemin du fichier ouvert dans l'éditeur, null : aucun document. */
	activeDocument: string | null;
	/** Endroit où l'ouvrir. Oublié dès qu'il est montré, ou au choix suivant. */
	target: SearchTarget | null;
	setActiveDocument: (activeDocument: string | null) => void;
	openAt: (activeDocument: string, target: SearchTarget) => void;
	clearTarget: () => void;
	reset: () => void;
};

const useActiveDocumentStore = create<ActiveDocumentState>()((set) => ({
	activeDocument: null,
	target: null,
	setActiveDocument: (activeDocument) => set({ activeDocument, target: null }),
	openAt: (activeDocument, target) => set({ activeDocument, target }),
	clearTarget: () => set({ target: null }),
	reset: () => set({ activeDocument: null, target: null }),
}));

export { useActiveDocumentStore };
