import { create } from "zustand";

import { useSearchStore } from "@/stores/search";

type FocusModeState = {
	enabled: boolean;
	/**
	 * Barres demandées dans ce mode. Pendant une recherche, celle de droite
	 * s'affiche même sans l'être : voir useIsToolBarShown.
	 */
	projectBarShown: boolean;
	toolBarShown: boolean;
	setEnabled: (enabled: boolean) => void;
	toggleProjectBar: () => void;
	toggleToolBar: () => void;
};

/**
 * Mode concentration. Ses barres ont leur propre état, masquées à chaque entrée :
 * useLayoutStore ne change pas, et elles se retrouvent comme elles étaient. Jamais rétabli au lancement.
 */
const useFocusModeStore = create<FocusModeState>()((set, get) => ({
	enabled: false,
	projectBarShown: false,
	toolBarShown: false,
	setEnabled: (enabled) => {
		// La barre de droite, où est la recherche, va être masquée.
		if (enabled) useSearchStore.getState().close();
		set({ enabled, projectBarShown: false, toolBarShown: false });
	},
	toggleProjectBar: () =>
		set((state) => ({ projectBarShown: !state.projectBarShown })),
	toggleToolBar: () => {
		const search = useSearchStore.getState();
		const isShown = get().toolBarShown || search.opened;
		set({ toolBarShown: !isShown });
		// Elle continuerait sinon sans se voir.
		if (isShown) search.close();
	},
}));

/** En mode concentration, la recherche montre la barre de droite le temps d'elle-même. */
function useIsToolBarShown(): boolean {
	const isShown = useFocusModeStore((state) => state.toolBarShown);
	const isSearching = useSearchStore((state) => state.opened);
	return isShown || isSearching;
}

export { useFocusModeStore, useIsToolBarShown };
