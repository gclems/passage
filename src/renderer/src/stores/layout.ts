import { create } from "zustand";
import { persist } from "zustand/middleware";

type LayoutState = {
	projectBarOpened: boolean;
	toolBarOpened: boolean;
	toggleProjectBar: () => void;
	toggleToolBar: () => void;
};

const useLayoutStore = create<LayoutState>()(
	persist(
		(set) => ({
			projectBarOpened: true,
			toolBarOpened: true,
			toggleProjectBar: () =>
				set((state) => ({ projectBarOpened: !state.projectBarOpened })),
			toggleToolBar: () =>
				set((state) => ({ toolBarOpened: !state.toolBarOpened })),
		}),
		{
			name: "layout",
			partialize: (state) => ({
				projectBarOpened: state.projectBarOpened,
				toolBarOpened: state.toolBarOpened,
			}),
		},
	),
);

export { useLayoutStore };
