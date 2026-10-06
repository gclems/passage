import { create } from "zustand";

type ActiveBookState = {
	/** Nom du dossier du tome affiché, null : le premier tome du projet. */
	activeBook: string | null;
	setActiveBook: (activeBook: string) => void;
	reset: () => void;
};

const useActiveBookStore = create<ActiveBookState>()((set) => ({
	activeBook: null,
	setActiveBook: (activeBook) => set({ activeBook }),
	reset: () => set({ activeBook: null }),
}));

export { useActiveBookStore };
