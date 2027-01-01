import type { DocumentFields } from "@shared/document-fields";
import { create } from "zustand";

type DocumentFieldsState = {
	/**
	 * Métadonnées du document affiché, telles que lues ou écrites en dernier.
	 * fields null : en-tête invalide.
	 */
	current: { path: string; fields: DocumentFields | null } | null;
	/** Opérations demandées et pas encore finies : à attendre avant de fermer. */
	pending: number;
	setCurrent: (path: string, fields: DocumentFields | null) => void;
	addPending: (count: 1 | -1) => void;
	reset: () => void;
};

const useDocumentFieldsStore = create<DocumentFieldsState>()((set) => ({
	current: null,
	pending: 0,
	setCurrent: (path, fields) => set({ current: { path, fields } }),
	addPending: (count) => set(({ pending }) => ({ pending: pending + count })),
	reset: () => set({ current: null }),
}));

export { useDocumentFieldsStore };
