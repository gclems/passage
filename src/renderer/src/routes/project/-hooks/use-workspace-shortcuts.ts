import { useShortcut } from "@/hooks/use-shortcut";
import { useLayoutStore } from "@/stores/layout";

function useWorkspaceShortcuts() {
	const toggleProjectBar = useLayoutStore((state) => state.toggleProjectBar);
	const toggleToolBar = useLayoutStore((state) => state.toggleToolBar);

	useShortcut({ code: "KeyB", mod: true }, toggleProjectBar);
	useShortcut({ code: "KeyB", mod: true, shift: true }, toggleToolBar);
}

export { useWorkspaceShortcuts };
