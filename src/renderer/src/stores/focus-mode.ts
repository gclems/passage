import { create } from "zustand";

import { useSearchStore } from "@/stores/search";

type FocusModeState = {
	enabled: boolean;
	setEnabled: (enabled: boolean) => void;
};

/**
 * Mode concentration. Ne touche pas à useLayoutStore : les barres, seulement
 * masquées, se retrouvent comme elles étaient. Jamais rétabli au lancement.
 */
const useFocusModeStore = create<FocusModeState>()((set) => ({
	enabled: false,
	setEnabled: (enabled) => {
		// La barre de droite, où est la recherche, va être masquée.
		if (enabled) useSearchStore.getState().close();
		set({ enabled });
	},
}));

export { useFocusModeStore };
