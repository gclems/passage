import { createFileRoute } from "@tanstack/react-router";

import { Editor } from "@/routes/project/_components/editor/editor";
import { ProjectBar } from "@/routes/project/_components/project-bar/project-bar";
import { ToolBar } from "@/routes/project/_components/tool-bar/tool-bar";
import { useProjectFs } from "@/routes/project/_hooks/use-project-fs";
import { useWorkspaceShortcuts } from "@/routes/project/_hooks/use-workspace-shortcuts";

export const Route = createFileRoute("/project/")({
	// path : fichier d'entrée du projet (.passage), son dossier est la racine du projet.
	validateSearch: (search: Record<string, unknown>): { path: string } => ({
		path: typeof search.path === "string" ? search.path : "",
	}),
	component: ProjectWorkspace,
});

function ProjectWorkspace(): React.JSX.Element {
	const { path } = Route.useSearch();
	useWorkspaceShortcuts();
	useProjectFs(path);

	return (
		<div className="flex h-screen w-full overflow-hidden">
			<ProjectBar />
			<main className="h-screen flex-1 overflow-hidden">
				<Editor />
			</main>
			<ToolBar />
		</div>
	);
}
