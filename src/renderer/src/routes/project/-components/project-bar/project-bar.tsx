import { useTranslation } from "react-i18next";

import { BookSelect } from "@/routes/project/-components/project-bar/book-select";
import { Category } from "@/routes/project/-components/project-bar/category";
import { ManuscriptPanel } from "@/routes/project/-components/project-bar/manuscript-panel";
import { NotesPanel } from "@/routes/project/-components/project-bar/notes-panel";
import { TrashPanel } from "@/routes/project/-components/project-bar/trash-panel";
import { UnclassifiedPanel } from "@/routes/project/-components/project-bar/unclassified-panel";
import { Sidebar } from "@/routes/project/-components/sidebar";
import {
	flattenNodes,
	useActiveBook,
	useBooks,
} from "@/routes/project/-hooks/use-books";
import { useNotes } from "@/routes/project/-hooks/use-notes";
import { useLayoutStore } from "@/stores/layout";

function ProjectBar() {
	const { t } = useTranslation();
	const opened = useLayoutStore((state) => state.projectBarOpened);
	const toggle = useLayoutStore((state) => state.toggleProjectBar);

	const books = useBooks();
	const activeBook = useActiveBook(books);

	const noteCategories = useNotes();

	return (
		<Sidebar side="left" opened={opened} toggle={toggle}>
			<div className="space-y-4">
				<BookSelect books={books} activeBook={activeBook} />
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
				{noteCategories.map((category) => (
					<Category key={category.name} title={category.title}>
						<NotesPanel notes={category.notes} />
					</Category>
				))}
			</div>
		</Sidebar>
	);
}

export { ProjectBar };
