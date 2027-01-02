import { create } from "zustand";

/** Ce qui est proposé à l'ouverture, au lieu du tome affiché en Word. */
type ExportTarget = { book: string; format: "docx" | "epub" };

type ExportDialogState = {
	opened: boolean;
	target: ExportTarget | null;
	setOpened: (opened: boolean) => void;
	open: (target?: ExportTarget) => void;
};

// Partagé : l'export se demande depuis l'éditeur, l'aperçu ou le menu natif.
const useExportDialogStore = create<ExportDialogState>()((set) => ({
	opened: false,
	target: null,
	setOpened: (opened) => set({ opened }),
	open: (target) => set({ opened: true, target: target ?? null }),
}));

export type { ExportTarget };
export { useExportDialogStore };
