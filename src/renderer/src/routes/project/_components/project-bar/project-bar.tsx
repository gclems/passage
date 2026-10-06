import { useTranslation } from "react-i18next";

import { BookSelect } from "@/routes/project/_components/project-bar/book-select";
import { Category } from "@/routes/project/_components/project-bar/category";
import { ManuscriptPanel } from "@/routes/project/_components/project-bar/manuscript-panel";
import { Sidebar } from "@/routes/project/_components/sidebar";
import { useActiveBook, useBooks } from "@/routes/project/_hooks/use-books";
import { useLayoutStore } from "@/stores/layout";

function ProjectBar() {
	const { t } = useTranslation();
	const opened = useLayoutStore((state) => state.projectBarOpened);
	const toggle = useLayoutStore((state) => state.toggleProjectBar);
	const books = useBooks();
	const activeBook = useActiveBook(books);

	return (
		<Sidebar side="left" opened={opened} toggle={toggle}>
			<div className="space-y-4">
				<BookSelect books={books} activeBook={activeBook} />
				<Category title={t("project.categories.manuscript")}>
					<ManuscriptPanel nodes={activeBook?.nodes ?? []} />
				</Category>
				<Category title={t("project.categories.characters")}></Category>
				<Category title={t("project.categories.places")}></Category>
				<Category title={t("project.categories.events")}></Category>
			</div>
		</Sidebar>
	);
}

export { ProjectBar };
