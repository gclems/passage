import { useTranslation } from "react-i18next";

import { Sidebar } from "@/routes/project/-components/sidebar";
import { useLayoutStore } from "@/stores/layout";

function ToolBar() {
	const { t } = useTranslation();
	const opened = useLayoutStore((state) => state.toolBarOpened);
	const toggle = useLayoutStore((state) => state.toggleToolBar);

	return (
		<Sidebar side="right" opened={opened} toggle={toggle}>
			{t("project.toolBar")}
		</Sidebar>
	);
}

export { ToolBar };
