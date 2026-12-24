import type { ProjectFsErrorCode } from "@shared/project-fs-error";
import { create } from "zustand";

type FsRoot = Awaited<ReturnType<Window["api"]["projectFs"]["readTree"]>>;

type ProjectTreeState = {
	/** Arborescence du projet ouvert, null tant qu'elle n'est pas chargée. */
	tree: FsRoot | null;
	/** Échec de l'ouverture du projet. */
	error: ProjectFsErrorCode | null;
	setTree: (tree: FsRoot) => void;
	setError: (error: ProjectFsErrorCode) => void;
	reset: () => void;
};

const useProjectTreeStore = create<ProjectTreeState>()((set) => ({
	tree: null,
	error: null,
	setTree: (tree) => set({ tree, error: null }),
	setError: (error) => set({ error }),
	reset: () => set({ tree: null, error: null }),
}));

export { useProjectTreeStore };
