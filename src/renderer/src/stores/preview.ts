import { create } from "zustand";

type PreviewState = {
	opened: boolean;
	setOpened: (opened: boolean) => void;
	open: () => void;
};

// Partagé : l'aperçu se demande depuis l'éditeur ou le menu natif.
const usePreviewStore = create<PreviewState>()((set) => ({
	opened: false,
	setOpened: (opened) => set({ opened }),
	open: () => set({ opened: true }),
}));

export { usePreviewStore };
