import { create } from "zustand";

type VersionsView = "create" | "history";

type VersionsDialogState = {
	/** null : fenêtre fermée. */
	view: VersionsView | null;
	/** true pendant une opération : la fenêtre reste ouverte jusqu'à sa fin. */
	isBusy: boolean;
	setView: (view: VersionsView | null) => void;
	setBusy: (isBusy: boolean) => void;
};

// Partagé : les versions se demandent depuis l'éditeur ou le menu natif.
const useVersionsDialogStore = create<VersionsDialogState>()((set) => ({
	view: null,
	isBusy: false,
	setView: (view) => set((state) => (state.isBusy ? state : { view })),
	setBusy: (isBusy) => set({ isBusy }),
}));

export type { VersionsView };
export { useVersionsDialogStore };
