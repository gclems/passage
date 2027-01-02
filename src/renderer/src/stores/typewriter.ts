import { create } from "zustand";

type TypewriterState = {
	/** La ligne du curseur reste au centre. Réglage gardé par le main. */
	enabled: boolean;
};

const useTypewriterStore = create<TypewriterState>()(() => ({
	enabled: false,
}));

export { useTypewriterStore };
