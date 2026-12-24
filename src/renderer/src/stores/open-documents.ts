import type { Node } from "@tiptap/pm/model";
import { create } from "zustand";

type OpenDocument = {
	/** Contenu courant dans l'éditeur. */
	doc: Node;
	/** Contenu tel qu'il est sur le disque. */
	saved: Node;
};

type OpenDocumentsState = {
	/**
	 * Documents ouverts depuis l'ouverture du projet, par chemin. Le contenu
	 * modifié y survit au changement de document, jusqu'à l'enregistrement.
	 */
	documents: Record<string, OpenDocument>;
	setDocument: (path: string, document: OpenDocument) => void;
	/** Nouveau contenu saisi dans l'éditeur. */
	setDoc: (path: string, doc: Node) => void;
	/** Contenu qui vient d'être écrit sur le disque. */
	setSaved: (path: string, saved: Node) => void;
	reset: () => void;
};

const useOpenDocumentsStore = create<OpenDocumentsState>()((set) => ({
	documents: {},
	setDocument: (path, document) =>
		set(({ documents }) => ({ documents: { ...documents, [path]: document } })),
	setDoc: (path, doc) =>
		set((state) => {
			const document = state.documents[path];
			if (!document) return state;
			return {
				documents: { ...state.documents, [path]: { ...document, doc } },
			};
		}),
	setSaved: (path, saved) =>
		set((state) => {
			const document = state.documents[path];
			// Le projet a pu être fermé pendant l'écriture.
			if (!document) return state;
			return {
				documents: {
					...state.documents,
					[path]: {
						...document,
						saved: adoptNode(saved, document.doc.type.schema),
					},
				},
			};
		}),
	reset: () => set({ documents: {} }),
}));

/**
 * Chaque éditeur a son propre schéma, et deux nœuds de schémas différents ne
 * sont jamais égaux : à appeler avant de comparer le contenu de deux éditeurs.
 */
function adoptNode(node: Node, schema: Node["type"]["schema"]): Node {
	return node.type.schema === schema
		? node
		: schema.nodeFromJSON(node.toJSON());
}

function isUnsaved(document: OpenDocument): boolean {
	return !document.doc.eq(document.saved);
}

/** true si le document a des modifications non enregistrées. */
function useIsUnsaved(path: string | undefined): boolean {
	return useOpenDocumentsStore((state) => {
		const document = path === undefined ? undefined : state.documents[path];
		return document !== undefined && isUnsaved(document);
	});
}

/** true si au moins un document a des modifications non enregistrées. */
function hasUnsaved({ documents } = useOpenDocumentsStore.getState()): boolean {
	return Object.values(documents).some(isUnsaved);
}

function useHasUnsaved(): boolean {
	return useOpenDocumentsStore((state) => hasUnsaved(state));
}

export {
	adoptNode,
	hasUnsaved,
	isUnsaved,
	useHasUnsaved,
	useIsUnsaved,
	useOpenDocumentsStore,
};
