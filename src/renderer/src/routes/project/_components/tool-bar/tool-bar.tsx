import { Sidebar } from "@/routes/project/_components/sidebar";
import { useLayoutStore } from "@/stores/layout";

function ToolBar() {
	const opened = useLayoutStore((state) => state.toolBarOpened);
	const toggle = useLayoutStore((state) => state.toggleToolBar);

	return (
		<Sidebar side="right" opened={opened} toggle={toggle}>
			Toolbar
		</Sidebar>
	);
}

export { ToolBar };
