import { createFileRoute } from "@tanstack/react-router";

import { Editor } from "@/routes/project/-components/editor/editor";
import { ProjectBar } from "@/routes/project/-components/project-bar/project-bar";
import { ProjectError } from "@/routes/project/-components/project-error";
import { ToolBar } from "@/routes/project/-components/tool-bar/tool-bar";
import { useProjectFs } from "@/routes/project/-hooks/use-project-fs";
import { useUnsavedGuard } from "@/routes/project/-hooks/use-unsaved-guard";
import { useWorkspaceShortcuts } from "@/routes/project/-hooks/use-workspace-shortcuts";
import { useProjectTreeStore } from "@/stores/project-tree";

export const Route = createFileRoute("/project/")({
	// path : fichier d'entrée du projet (.passage), son dossier est la racine du projet.
	validateSearch: (search: Record<string, unknown>): { path: string } => ({
		path: typeof search.path === "string" ? search.path : "",
	}),
	component: ProjectWorkspace,
});

function ProjectWorkspace(): React.JSX.Element {
	const { path } = Route.useSearch();
	const error = useProjectTreeStore((state) => state.error);
	useWorkspaceShortcuts();
	useProjectFs(path);
	useUnsavedGuard();

	return (
		<div className="flex h-screen w-full overflow-hidden">
			<ProjectBar />
			<main className="h-screen flex-1 overflow-hidden">
				{error ? <ProjectError code={error} /> : <Editor />}
			</main>
			<ToolBar />
		</div>
	);
}
