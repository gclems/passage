import { useCallback, useEffect, useRef, useState } from "react";

import { Tick02Icon, UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { BookTarget } from "@shared/books";
import { bookPath, MANUSCRIPT_FILE } from "@shared/project";
import { useTranslation } from "react-i18next";
import { cn, Menu, Popover } from "shanty-ui";

import { DeleteDialog } from "@/routes/project/-components/project-bar/delete-dialog";
import { MissingMark } from "@/routes/project/-components/project-bar/document-button";
import { EditableTitle } from "@/routes/project/-components/project-bar/editable-title";
import { NewItem } from "@/routes/project/-components/project-bar/new-item";
import {
	createBook,
	deleteBook,
	moveBook,
	unlistBook,
} from "@/routes/project/-hooks/book-files";
import type { FileCounts } from "@/routes/project/-hooks/count-files";
import {
	type DirectoryEntry,
	inspectDirectory,
} from "@/routes/project/-hooks/document-files";
import { renameBook } from "@/routes/project/-hooks/manuscript-files";
import {
	type Book,
	countChapters,
	flattenNodes,
} from "@/routes/project/-hooks/use-books";
import { useWords } from "@/routes/project/-hooks/use-counts";
import { useRunStructure } from "@/routes/project/-hooks/use-run-structure";
import { useActiveBookStore } from "@/stores/active-book";

type DropTarget = { place: "before" | "after"; name: string };

/**
 * Tome affiché. Ouvre la liste des tomes, où choisir, créer, renommer, ordonner
 * et supprimer : elle contient des champs et des menus, d'où un Popover.
 */
function BookSwitcher({
	books,
	activeBook,
	fileCounts,
}: {
	books: Book[];
	activeBook: Book | null;
	fileCounts: FileCounts;
}) {
	const { t } = useTranslation();
	const run = useRunStructure();
	const setActiveBook = useActiveBookStore((state) => state.setActiveBook);
	const [opened, setOpened] = useState(false);
	/** Tome qui doit recevoir le focus. */
	const [focusTarget, setFocusTarget] = useState<string | null>(null);
	const clearFocusTarget = useCallback(() => setFocusTarget(null), []);
	/** Tome qui a le focus : changer de place peut le lui faire perdre. */
	const focused = useRef<string | null>(null);
	const [dragged, setDragged] = useState<string | null>(null);
	const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
	const [deletion, setDeletion] = useState<{
		book: Book;
		entries: DirectoryEntry[];
	} | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: à chaque nouvelle liste
	useEffect(() => {
		if (document.activeElement === document.body) {
			setFocusTarget((target) => target ?? focused.current);
		}
	}, [books]);

	async function add(title: string): Promise<void> {
		const name = await run(createBook(title));
		if (name === null) return;
		setActiveBook(name);
		setOpened(false);
	}

	function move(name: string, target: BookTarget): void {
		run(moveBook(name, target));
	}

	async function remove(book: Book): Promise<void> {
		if (book.missing) {
			await run(unlistBook(book.name));
			return;
		}
		const entries = await run(inspectDirectory(bookPath(book.name)));
		if (entries) setDeletion({ book, entries });
	}

	async function confirmDeletion(): Promise<void> {
		if (!deletion) return;
		const { book, entries } = deletion;
		const index = books.findIndex(({ name }) => name === book.name);
		const next = books[index + 1] ?? books[index - 1];
		setDeletion(null);
		if (!(await run(deleteBook(book.name, entries)))) return;
		focused.current = null;
		if (!next) return;
		if (activeBook?.name === book.name) setActiveBook(next.name);
		setFocusTarget(next.name);
	}

	function endDrag(): void {
		setDragged(null);
		setDropTarget(null);
	}

	return (
		<Popover open={opened} onOpenChange={setOpened}>
			<Popover.Trigger
				render={
					<button
						type="button"
						className="flex w-full items-center gap-x-1.5 rounded-md px-2 py-1 text-left hover:bg-foreground/5"
					/>
				}
			>
				<span className="min-w-0 flex-1">
					<span className="flex items-center gap-x-1 font-semibold">
						<span className="truncate">
							{activeBook?.title ?? t("project.books.none")}
						</span>
						{activeBook?.missing && (
							<MissingMark label={t("project.books.missing")} />
						)}
					</span>
					{activeBook && (
						<BookDetails
							book={activeBook}
							position={books.indexOf(activeBook) + 1}
							total={books.length}
							fileCounts={fileCounts}
						/>
					)}
				</span>
				<HugeiconsIcon icon={UnfoldMoreIcon} size={16} className="shrink-0" />
			</Popover.Trigger>
			<Popover.Popup>
				<div className="-mx-4 -my-2 w-[300px]">
					<ul
						aria-label={t("project.books.list")}
						className="max-h-[60vh] overflow-y-auto"
						onFocus={({ target }) => {
							focused.current =
								target.closest("li")?.getAttribute("data-book") ?? null;
						}}
						onBlur={({ relatedTarget }) => {
							// null aussi quand la ligne est déplacée.
							if (relatedTarget) focused.current = null;
						}}
					>
						{books.map((book, index) => {
							const { name, missing, listed } = book;
							const isActive = name === activeBook?.name;
							const drop = dropTarget?.name === name ? dropTarget.place : null;
							return (
								<li
									key={name}
									data-book={name}
									className="relative"
									onDragOver={(event) => {
										if (dragged === null) return;
										event.preventDefault();
										const { top, height } =
											event.currentTarget.getBoundingClientRect();
										const place =
											event.clientY < top + height / 2 ? "before" : "after";
										if (drop !== place) setDropTarget({ place, name });
									}}
									onDrop={(event) => {
										if (dragged === null) return;
										event.preventDefault();
										if (dropTarget && dragged !== name)
											move(dragged, dropTarget);
										endDrag();
									}}
								>
									<EditableTitle
										title={book.title}
										label={t("project.books.field")}
										shouldFocus={focusTarget === name}
										onFocused={clearFocusTarget}
										canRename={!missing}
										onRename={(title) => run(renameBook(name, title))}
										onDelete={() => remove(book)}
										deleteLabel={
											missing ? t("project.structure.removeMissing") : undefined
										}
										end={
											!book.invalid &&
											t("project.books.chapters", {
												count: countChapters(book.nodes),
											})
										}
										onShift={(place) => move(name, { place })}
										menuItems={
											<>
												<Menu.Item
													className="data-disabled:opacity-50"
													disabled={index === 0}
													onClick={() => move(name, { place: "up" })}
												>
													{t("project.structure.moveUp")}
												</Menu.Item>
												<Menu.Item
													className="data-disabled:opacity-50"
													disabled={index === books.length - 1}
													onClick={() => move(name, { place: "down" })}
												>
													{t("project.structure.moveDown")}
												</Menu.Item>
												<Menu.Separator />
											</>
										}
									>
										{(buttonProps) => (
											<button
												type="button"
												className={cn(
													"flex min-w-0 flex-1 items-center gap-x-1 self-stretch px-1 text-left",
													isActive && "font-semibold",
												)}
												aria-current={isActive}
												title={
													listed ? undefined : t("project.books.unlistedHint")
												}
												draggable
												onDragStart={({ dataTransfer }) => {
													dataTransfer.effectAllowed = "move";
													setDragged(name);
												}}
												onDragEnd={endDrag}
												onClick={() => {
													setActiveBook(name);
													setOpened(false);
												}}
												{...buttonProps}
											>
												<span className="flex w-[18px] shrink-0">
													{isActive && (
														<HugeiconsIcon icon={Tick02Icon} size={16} />
													)}
												</span>
												<span
													className={cn(
														"truncate",
														missing && "line-through opacity-70",
													)}
												>
													{book.title}
												</span>
												{missing && (
													<MissingMark label={t("project.books.missing")} />
												)}
												{!listed && (
													<span className="shrink-0 font-normal text-foreground/95 text-xs">
														{t("project.books.unlisted")}
													</span>
												)}
											</button>
										)}
									</EditableTitle>
									{drop && dragged !== name && (
										<div
											className={cn(
												"pointer-events-none absolute inset-x-0 h-0.5 bg-accent-foreground",
												drop === "before" ? "top-0" : "bottom-0",
											)}
										/>
									)}
								</li>
							);
						})}
					</ul>
					<div className="mt-1 flex border-border border-t pt-1">
						<NewItem
							label={t("project.books.new")}
							fieldLabel={t("project.books.field")}
							onCreate={add}
						/>
					</div>
					{deletion && (
						<DeleteDialog
							title={t("project.books.delete.title", {
								title: deletion.book.title,
							})}
							description={t("project.books.delete.description")}
							entries={deletedEntries(deletion.book, deletion.entries)}
							confirmLabel={t("project.books.delete.confirm")}
							onConfirm={confirmDeletion}
							onClose={() => setDeletion(null)}
						/>
					)}
				</div>
			</Popover.Popup>
		</Popover>
	);
}

/** Place du tome s'il y en a plusieurs, chapitres, et mots dès qu'ils sont comptés. */
function BookDetails({
	book: { nodes, invalid },
	position,
	total,
	fileCounts,
}: {
	book: Book;
	position: number;
	total: number;
	fileCounts: FileCounts;
}) {
	const { t } = useTranslation();
	const words = useWords(flattenNodes(nodes), fileCounts);

	const details = [
		total > 1 && t("project.books.position", { position, total }),
		!invalid && t("project.books.chapters", { count: countChapters(nodes) }),
		!invalid && words !== null && t("project.panel.words", { count: words }),
	];
	return (
		<span className="block truncate text-foreground/95 text-xs">
			{details.filter(Boolean).join(", ")}
		</span>
	);
}

/** Contenu d'un tome à supprimer : ses documents par leur titre, le reste par son nom. */
function deletedEntries(
	{ name, nodes, trash, unclassified }: Book,
	entries: DirectoryEntry[],
): { id: string; label: string }[] {
	const documents = [
		...flattenNodes(nodes),
		...unclassified,
		...flattenNodes(trash),
	];
	const paths = new Map(
		entries.map(({ path, isDirectory }) => [
			bookPath(name, path),
			isDirectory ? `${path}/` : path,
		]),
	);
	// Toujours là, et sans intérêt pour l'auteur.
	paths.delete(bookPath(name, MANUSCRIPT_FILE));
	const titled = documents
		.filter(({ filePath }) => paths.delete(filePath))
		.map(({ filePath, title }) => ({ id: filePath, label: title }));
	return [...titled, ...[...paths].map(([id, label]) => ({ id, label }))];
}

export { BookSwitcher };
