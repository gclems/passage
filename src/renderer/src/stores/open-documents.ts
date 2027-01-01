import { cleanSummary } from "@shared/document-fields";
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

/** Résumé en cours de saisie, dans le panneau des métadonnées. */
type SummaryDraft = {
	text: string;
	/** Résumé du disque sur lequel on écrit. */
	base: string;
	/** Résumé du disque s'il a changé entre-temps : à trancher par l'auteur. */
	conflict: string | null;
};

/** Étiquette en cours de saisie, pas encore ajoutée au document. */
type LabelInput = { path: string; text: string };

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
	/** Résumés saisis, par chemin de document, jusqu'à leur enregistrement. */
	summaries: Record<string, SummaryDraft>;
	labelInput: LabelInput | null;
	setDocument: (path: string, document: OpenDocument) => void;
	/** Nouveau contenu saisi dans l'éditeur. */
	setDoc: (path: string, doc: Node) => void;
	/** Contenu qui vient d'être écrit sur le disque. */
	setSaved: (path: string, saved: Node) => void;
	/** null : le conflit est réglé. */
	setConflict: (path: string, conflict: Conflict | null) => void;
	/** null : oublie la saisie. */
	setSummary: (path: string, summary: SummaryDraft | null) => void;
	setLabelInput: (labelInput: LabelInput | null) => void;
	/** Oublie un document dont le fichier vient d'être supprimé. */
	removeDocument: (path: string) => void;
	reset: () => void;
};

const useOpenDocumentsStore = create<OpenDocumentsState>()((set) => ({
	documents: {},
	conflicts: {},
	summaries: {},
	labelInput: null,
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
	setSummary: (path, summary) =>
		set((state) => {
			if (!summary && !state.summaries[path]) return state;
			const { [path]: _, ...summaries } = state.summaries;
			return {
				summaries: summary ? { ...summaries, [path]: summary } : summaries,
			};
		}),
	setLabelInput: (labelInput) => set({ labelInput }),
	removeDocument: (path) =>
		set((state) => {
			const { [path]: _document, ...documents } = state.documents;
			const { [path]: _conflict, ...conflicts } = state.conflicts;
			const { [path]: _summary, ...summaries } = state.summaries;
			const labelInput =
				state.labelInput?.path === path ? null : state.labelInput;
			return { documents, conflicts, summaries, labelInput };
		}),
	reset: () =>
		set({ documents: {}, conflicts: {}, summaries: {}, labelInput: null }),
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

function isSummaryUnsaved({ text, base }: SummaryDraft): boolean {
	return cleanSummary(text) !== base;
}

/** true si le texte diffère de celui auquel « Réinitialiser » revient. */
function useIsChangedSinceOpening(path: string | undefined): boolean {
	return useOpenDocumentsStore((state) => {
		const document = path === undefined ? undefined : state.documents[path];
		return document !== undefined && !document.doc.eq(document.opened);
	});
}

/** true si le texte ou le résumé du document n'est pas enregistré. */
function useIsUnsaved(path: string | undefined): boolean {
	return useOpenDocumentsStore((state) => {
		const document = path === undefined ? undefined : state.documents[path];
		const summary = path === undefined ? undefined : state.summaries[path];
		return (
			(document !== undefined && isUnsaved(document)) ||
			(summary !== undefined && isSummaryUnsaved(summary))
		);
	});
}

/** true si au moins un document a des modifications non enregistrées. */
function hasUnsaved(
	{ documents, summaries, labelInput } = useOpenDocumentsStore.getState(),
): boolean {
	return (
		Object.values(documents).some(isUnsaved) ||
		Object.values(summaries).some(isSummaryUnsaved) ||
		(labelInput !== null && labelInput.text.trim() !== "")
	);
}

function useHasUnsaved(): boolean {
	return useOpenDocumentsStore((state) => hasUnsaved(state));
}

export {
	adoptNode,
	attachDocument,
	hasUnsaved,
	isSummaryUnsaved,
	isUnsaved,
	useHasUnsaved,
	useIsChangedSinceOpening,
	useIsUnsaved,
	useOpenDocumentsStore,
};
