import { Select } from "shanty-ui";

import type { Book } from "@/routes/project/_hooks/use-books";
import { useActiveBookStore } from "@/stores/active-book";

/** Choix du tome affiché, masqué quand le projet n'en a qu'un. */
function BookSelect({
	books,
	activeBook,
}: {
	books: Book[];
	activeBook: Book | null;
}) {
	const setActiveBook = useActiveBookStore((state) => state.setActiveBook);

	if (books.length <= 1) return null;

	const items = books.map((book) => ({ value: book.name, label: book.title }));

	return (
		<Select
			items={items}
			value={items.find((item) => item.value === activeBook?.name) ?? null}
			onValueChange={(value) => {
				if (value) setActiveBook(value);
			}}
		/>
	);
}

export { BookSelect };
