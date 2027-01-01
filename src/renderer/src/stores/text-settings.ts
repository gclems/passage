import { create } from "zustand";

type TextSettingsState = {
	/** Langue du texte du projet ouvert, null avant sa lecture. */
	language: string | null;
	/** Typographie française appliquée à la saisie, si le texte est en français. */
	typography: boolean;
	setLanguage: (language: string | null) => void;
	setTypography: (typography: boolean) => void;
};

const useTextSettingsStore = create<TextSettingsState>()((set) => ({
	language: null,
	typography: true,
	setLanguage: (language) => set({ language }),
	setTypography: (typography) => set({ typography }),
}));

export { useTextSettingsStore };
