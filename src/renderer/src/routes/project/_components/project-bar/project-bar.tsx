import { Category } from "@/routes/project/_components/project-bar/category";
import { Sidebar } from "@/routes/project/_components/sidebar";
import { useLayoutStore } from "@/stores/layout";

function ProjectBar() {
	const opened = useLayoutStore((state) => state.projectBarOpened);
	const toggle = useLayoutStore((state) => state.toggleProjectBar);

	return (
		<Sidebar side="left" opened={opened} toggle={toggle}>
			<div className="space-y-4">
				<Category title="Manuscript"></Category>
				<Category title="Characters"></Category>
				<Category title="Places"></Category>
				<Category title="Events"></Category>
			</div>
		</Sidebar>
	);
}

export { ProjectBar };
