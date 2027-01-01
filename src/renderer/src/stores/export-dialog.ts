import { create } from "zustand";

type ExportDialogState = {
	opened: boolean;
	setOpened: (opened: boolean) => void;
	open: () => void;
};

// Partagé : l'export se demande depuis l'éditeur ou le menu natif.
const useExportDialogStore = create<ExportDialogState>()((set) => ({
	opened: false,
	setOpened: (opened) => set({ opened }),
	open: () => set({ opened: true }),
}));

export { useExportDialogStore };
