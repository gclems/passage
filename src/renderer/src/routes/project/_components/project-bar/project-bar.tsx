import { useTranslation } from "react-i18next";

import { Category } from "@/routes/project/_components/project-bar/category";
import { Sidebar } from "@/routes/project/_components/sidebar";
import { useLayoutStore } from "@/stores/layout";

function ProjectBar() {
	const { t } = useTranslation();
	const opened = useLayoutStore((state) => state.projectBarOpened);
	const toggle = useLayoutStore((state) => state.toggleProjectBar);

	return (
		<Sidebar side="left" opened={opened} toggle={toggle}>
			<div className="space-y-4">
				<Category title={t("project.categories.manuscript")}></Category>
				<Category title={t("project.categories.characters")}></Category>
				<Category title={t("project.categories.places")}></Category>
				<Category title={t("project.categories.events")}></Category>
			</div>
		</Sidebar>
	);
}

export { ProjectBar };
