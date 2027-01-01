import { Sidebar } from "@/routes/project/-components/sidebar";
import { Counter } from "@/routes/project/-components/tool-bar/counter";
import type { Book } from "@/routes/project/-hooks/use-books";
import { useLayoutStore } from "@/stores/layout";

function ToolBar({
	books,
	activeBook,
}: {
	books: Book[];
	activeBook: Book | null;
}) {
	const opened = useLayoutStore((state) => state.toolBarOpened);
	const toggle = useLayoutStore((state) => state.toggleToolBar);

	return (
		<Sidebar side="right" opened={opened} toggle={toggle}>
			<Counter books={books} activeBook={activeBook} />
		</Sidebar>
	);
}

export { ToolBar };
