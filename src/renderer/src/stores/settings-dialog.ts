import { create } from "zustand";

type SettingsDialogState = {
	opened: boolean;
	setOpened: (opened: boolean) => void;
	open: () => void;
};

// Partagé pour ouvrir les paramètres depuis n'importe quelle page ou le menu natif.
const useSettingsDialogStore = create<SettingsDialogState>()((set) => ({
	opened: false,
	setOpened: (opened) => set({ opened }),
	open: () => set({ opened: true }),
}));

export { useSettingsDialogStore };
