import { create } from "zustand";

import type { ExportTarget } from "@/stores/export-dialog";

type PreviewState = {
	opened: boolean;
	/** Tome et format prévisualisés, null hors de l'aperçu. */
	target: ExportTarget | null;
	setTarget: (target: ExportTarget | null) => void;
	setOpened: (opened: boolean) => void;
	open: () => void;
};

// Partagé : l'aperçu se demande depuis l'éditeur ou le menu natif.
const usePreviewStore = create<PreviewState>()((set) => ({
	opened: false,
	target: null,
	setTarget: (target) => set({ target }),
	setOpened: (opened) => set({ opened }),
	open: () => set({ opened: true }),
}));

export { usePreviewStore };
