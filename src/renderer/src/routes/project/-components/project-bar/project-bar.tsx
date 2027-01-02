import { useTranslation } from "react-i18next";

import { BooksSection } from "@/routes/project/-components/project-bar/books-section";
import { Category } from "@/routes/project/-components/project-bar/category";
import { ManuscriptPanel } from "@/routes/project/-components/project-bar/manuscript-panel";
import { NotesSection } from "@/routes/project/-components/project-bar/notes-section";
import { TrashPanel } from "@/routes/project/-components/project-bar/trash-panel";
import { UnclassifiedPanel } from "@/routes/project/-components/project-bar/unclassified-panel";
import { Sidebar } from "@/routes/project/-components/sidebar";
import { type Book, flattenNodes } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";

function ProjectBar({
	books,
	activeBook,
	noteCategories,
}: {
	books: Book[];
	activeBook: Book | null;
	noteCategories: NoteCategory[];
}) {
	const { t } = useTranslation();
	const opened = useLayoutStore((state) => state.projectBarOpened);
	const display = useFocusModeStore((state) => {
		if (!state.enabled) return "docked";
		return state.projectBarShown ? "overlay" : "hidden";
	});
	const toggle = useLayoutStore((state) => state.toggleProjectBar);

	return (
		<Sidebar side="left" opened={opened} toggle={toggle} display={display}>
			<div className="space-y-4">
				<BooksSection books={books} activeBook={activeBook} />
				<Category title={t("project.categories.manuscript")}>
					{activeBook && (
						<ManuscriptPanel key={activeBook.name} book={activeBook} />
					)}
				</Category>
				{activeBook && activeBook.unclassified.length > 0 && (
					<Category
						title={t("project.categories.unclassified", {
							total: activeBook.unclassified.length,
						})}
					>
						<UnclassifiedPanel book={activeBook} />
					</Category>
				)}
				{activeBook && activeBook.trash.length > 0 && (
					<Category
						title={t("project.categories.trash", {
							total: flattenNodes(activeBook.trash).length,
						})}
					>
						<TrashPanel key={activeBook.name} book={activeBook} />
					</Category>
				)}
				<NotesSection categories={noteCategories} />
			</div>
		</Sidebar>
	);
}

export { ProjectBar };
