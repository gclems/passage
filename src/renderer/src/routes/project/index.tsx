import { projectFolderName } from "@shared/project";
import { createFileRoute } from "@tanstack/react-router";

import { ConflictDialog } from "@/routes/project/-components/conflict-dialog";
import { Editor } from "@/routes/project/-components/editor/editor";
import { ExportDialog } from "@/routes/project/-components/export-dialog";
import { PreviewDialog } from "@/routes/project/-components/preview/preview-dialog";
import { ProjectBar } from "@/routes/project/-components/project-bar/project-bar";
import { ProjectError } from "@/routes/project/-components/project-error";
import { RecoveryDialog } from "@/routes/project/-components/recovery-dialog";
import { ToolBar } from "@/routes/project/-components/tool-bar/tool-bar";
import { VersionsDialog } from "@/routes/project/-components/versions/versions-dialog";
import { useAutoSave } from "@/routes/project/-hooks/use-auto-save";
import { useActiveBook, useBooks } from "@/routes/project/-hooks/use-books";
import { useManuscriptCounts } from "@/routes/project/-hooks/use-counts";
import { useExternalChanges } from "@/routes/project/-hooks/use-external-changes";
import { useFocusMode } from "@/routes/project/-hooks/use-focus-mode";
import { useNotes } from "@/routes/project/-hooks/use-notes";
import { useProject } from "@/routes/project/-hooks/use-project";
import { useProjectFs } from "@/routes/project/-hooks/use-project-fs";
import { useTextSettings } from "@/routes/project/-hooks/use-text-settings";
import { useTypewriter } from "@/routes/project/-hooks/use-typewriter";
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
	useExternalChanges();
	useAutoSave();
	useTextSettings();
	useTypewriter();
	useFocusMode();
	const project = useProject();
	const books = useBooks(project);
	const activeBook = useActiveBook(books);
	const noteCategories = useNotes();
	const fileCounts = useManuscriptCounts(books, activeBook);
	const projectTitle = project?.title || projectFolderName(path);

	return (
		<div className="flex h-screen w-full overflow-hidden">
			<ProjectBar
				projectTitle={projectTitle}
				books={books}
				activeBook={activeBook}
				noteCategories={noteCategories}
				fileCounts={fileCounts}
			/>
			<main className="h-screen flex-1 overflow-hidden">
				{error ? (
					<ProjectError code={error} />
				) : (
					<Editor
						projectTitle={projectTitle}
						books={books}
						noteCategories={noteCategories}
					/>
				)}
			</main>
			<ToolBar
				books={books}
				activeBook={activeBook}
				noteCategories={noteCategories}
				fileCounts={fileCounts}
			/>
			<PreviewDialog books={books} activeBook={activeBook} />
			<ExportDialog books={books} activeBook={activeBook} />
			<VersionsDialog />
			<ConflictDialog />
			<RecoveryDialog />
		</div>
	);
}
