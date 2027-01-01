import type { SearchQuery } from "@shared/text-search";
import { create } from "zustand";

import { useLayoutStore } from "@/stores/layout";

/** Tout le projet, ou le seul document affiché. */
type SearchScope = "project" | "document";

type SearchOptions = {
	scope: SearchScope;
	includeTrash: boolean;
	/** Un nouvel objet à chaque changement : sert à reconnaître ses résultats. */
	query: SearchQuery;
};

type SearchState = SearchOptions & {
	opened: boolean;
	/** Change à chaque demande d'ouverture : le champ reprend alors le focus. */
	request: number;
	/** La barre de droite était repliée : elle le redevient à la fermeture. */
	hasOpenedToolBar: boolean;
	open: (scope: SearchScope) => void;
	close: () => void;
	setOptions: (options: Partial<SearchOptions>) => void;
	reset: () => void;
};

const INITIAL = {
	opened: false,
	hasOpenedToolBar: false,
	scope: "project",
	includeTrash: false,
	query: { text: "", wholeWord: false, exact: false },
} satisfies Partial<SearchState>;

const useSearchStore = create<SearchState>()((set, get) => ({
	...INITIAL,
	request: 0,
	open: (scope) => {
		const { toolBarOpened, toggleToolBar } = useLayoutStore.getState();
		if (!toolBarOpened) toggleToolBar();
		set(({ request, hasOpenedToolBar }) => ({
			opened: true,
			scope,
			request: request + 1,
			hasOpenedToolBar: hasOpenedToolBar || !toolBarOpened,
		}));
	},
	close: () => {
		const { opened, hasOpenedToolBar } = get();
		if (!opened) return;
		set({ opened: false, hasOpenedToolBar: false });
		const { toolBarOpened, toggleToolBar } = useLayoutStore.getState();
		if (hasOpenedToolBar && toolBarOpened) toggleToolBar();
	},
	setOptions: (options) => set(options),
	reset: () => {
		get().close();
		set(INITIAL);
	},
}));

export type { SearchScope };
export { useSearchStore };
