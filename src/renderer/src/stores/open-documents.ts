import type { Node } from "@tiptap/pm/model";
import { create } from "zustand";

type OpenDocument = {
	/** Contenu courant dans l'éditeur. */
	doc: Node;
	/** Contenu tel qu'il est sur le disque. */
	saved: Node;
	/**
	 * Contenu à la première ouverture depuis l'ouverture du projet, ou au
	 * dernier rechargement d'un changement extérieur.
	 */
	opened: Node;
};

/** Contenu du disque qui diffère de celui sur lequel on écrivait. */
type Conflict = {
	/** Corps Markdown lu sur le disque. */
	body: string;
	/** true si l'utilisateur a choisi de trancher plus tard. */
	postponed: boolean;
};

type OpenDocumentsState = {
	/**
	 * Documents ouverts depuis l'ouverture du projet, par chemin. Le contenu
	 * modifié y survit au changement de document, jusqu'à l'enregistrement.
	 */
	documents: Record<string, OpenDocument>;
	/**
	 * Documents modifiés à la fois dans l'éditeur et hors de Passage, par
	 * chemin : à trancher par l'utilisateur avant tout enregistrement.
	 */
	conflicts: Record<string, Conflict>;
	setDocument: (path: string, document: OpenDocument) => void;
	/** Nouveau contenu saisi dans l'éditeur. */
	setDoc: (path: string, doc: Node) => void;
	/** Contenu qui vient d'être écrit sur le disque. */
	setSaved: (path: string, saved: Node) => void;
	/** null : le conflit est réglé. */
	setConflict: (path: string, conflict: Conflict | null) => void;
	/** Oublie un document dont le fichier vient d'être supprimé. */
	removeDocument: (path: string) => void;
	reset: () => void;
};

const useOpenDocumentsStore = create<OpenDocumentsState>()((set) => ({
	documents: {},
	conflicts: {},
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
	setConflict: (path, conflict) =>
		set((state) => {
			if (!conflict && !state.conflicts[path]) return state;
			const { [path]: _, ...conflicts } = state.conflicts;
			return {
				conflicts: conflict ? { ...conflicts, [path]: conflict } : conflicts,
			};
		}),
	removeDocument: (path) =>
		set((state) => {
			const { [path]: _document, ...documents } = state.documents;
			const { [path]: _conflict, ...conflicts } = state.conflicts;
			return { documents, conflicts };
		}),
	reset: () => set({ documents: {}, conflicts: {} }),
}));

/**
 * Inscrit le document qu'un éditeur vient d'ouvrir et renvoie le contenu qu'il
 * doit afficher. Un document déjà ouvert garde celui du store : il a pu être
 * rechargé ou restauré depuis la création de l'éditeur, dont l'ancien contenu
 * passerait sinon pour une modification, enregistrée par-dessus le disque.
 */
function attachDocument(path: string, editorDoc: Node): Node {
	const { documents, setDocument } = useOpenDocumentsStore.getState();
	const previous = documents[path];
	const { schema } = editorDoc.type;
	const document = previous
		? {
				doc: adoptNode(previous.doc, schema),
				saved: adoptNode(previous.saved, schema),
				opened: adoptNode(previous.opened, schema),
			}
		: { doc: editorDoc, saved: editorDoc, opened: editorDoc };
	setDocument(path, document);
	return document.doc;
}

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

/** true si le texte diffère de celui auquel « Réinitialiser » revient. */
function useIsChangedSinceOpening(path: string | undefined): boolean {
	return useOpenDocumentsStore((state) => {
		const document = path === undefined ? undefined : state.documents[path];
		return document !== undefined && !document.doc.eq(document.opened);
	});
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
	attachDocument,
	hasUnsaved,
	isUnsaved,
	useHasUnsaved,
	useIsChangedSinceOpening,
	useIsUnsaved,
	useOpenDocumentsStore,
};
