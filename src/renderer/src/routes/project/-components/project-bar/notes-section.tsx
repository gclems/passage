import { useCallback, useMemo, useState } from "react";

import { Add01Icon, ChevronRightIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "react-i18next";
import { Button, cn } from "shanty-ui";

import { DeleteDialog } from "@/routes/project/-components/project-bar/delete-dialog";
import { DocumentButton } from "@/routes/project/-components/project-bar/document-button";
import { EditableTitle } from "@/routes/project/-components/project-bar/editable-title";
import { NewItem } from "@/routes/project/-components/project-bar/new-item";
import { PanelList } from "@/routes/project/-components/project-bar/panel-list";
import { WordCount } from "@/routes/project/-components/project-bar/row";
import { TitleInput } from "@/routes/project/-components/project-bar/title-input";
import {
	categoryPath,
	createCategory,
	createNote,
	deleteCategory,
	deleteNote,
	inspectCategory,
	renameCategory,
	renameNote,
} from "@/routes/project/-hooks/note-files";
import { useFileCounts } from "@/routes/project/-hooks/use-counts";
import type { Note, NoteCategory } from "@/routes/project/-hooks/use-notes";
import type { ProjectPanel } from "@/routes/project/-hooks/use-project-panel";
import { useRunStructure } from "@/routes/project/-hooks/use-run-structure";
import { useActiveDocumentStore } from "@/stores/active-document";

type Deletion =
	| { kind: "note"; note: Note }
	| {
			kind: "category";
			category: NoteCategory;
			entries: Awaited<ReturnType<typeof inspectCategory>>;
	  };

/** Catégories de notes, où créer, renommer et supprimer. */
function NotesSection({
	categories,
	panel: { visible, collapsed, setCollapsed },
	footer,
}: {
	categories: NoteCategory[];
	panel: ProjectPanel;
	footer: HTMLElement | null;
}) {
	const { t } = useTranslation();
	const run = useRunStructure();
	const setActiveDocument = useActiveDocumentStore(
		(state) => state.setActiveDocument,
	);
	const fileCounts = useFileCounts(
		useMemo(() => categories.flatMap(({ notes }) => notes), [categories]),
	);
	/** Nom de la catégorie où l'on saisit le titre d'une nouvelle note. */
	const [adding, setAdding] = useState<string | null>(null);
	/** Chemin de la note ou de la catégorie qui doit recevoir le focus. */
	const [focusTarget, setFocusTarget] = useState<string | null>(null);
	const clearFocusTarget = useCallback(() => setFocusTarget(null), []);
	const [deletion, setDeletion] = useState<Deletion | null>(null);

	const isVisible = (path: string) => visible?.has(path) ?? true;
	const shown = categories.filter(({ name }) => isVisible(categoryPath(name)));

	function toggle(path: string, isExpanded: boolean): void {
		setCollapsed((collapsed) => {
			const next = new Set(collapsed);
			if (isExpanded) next.delete(path);
			else next.add(path);
			return next;
		});
	}

	async function addCategory(title: string): Promise<void> {
		const name = await run(createCategory(title));
		if (name === null) return;
		setFocusTarget(categoryPath(name));
	}

	async function addNote(category: string, title: string): Promise<void> {
		const path = await run(createNote(category, title));
		if (path === null) return;
		setActiveDocument(path);
		setFocusTarget(path);
	}

	async function askDeleteCategory(category: NoteCategory): Promise<void> {
		const entries = await run(inspectCategory(category.name));
		if (entries) setDeletion({ kind: "category", category, entries });
	}

	async function confirmDeletion(): Promise<void> {
		if (!deletion) return;
		// Cherché avant la suppression, tant que l'élément est dans la liste.
		const next = focusAfter(deletion, categories);
		// Fermé d'abord : en se fermant, le dialogue rend le focus à sa façon.
		setDeletion(null);
		const isDeleted = await run(
			deletion.kind === "note"
				? deleteNote(deletion.note.filePath)
				: deleteCategory(deletion.category.name, deletion.entries),
		);
		if (isDeleted) setFocusTarget(next);
	}

	return (
		<PanelList
			isEmpty={visible !== null && shown.length === 0}
			footer={footer}
			action={
				<NewItem
					label={t("project.notes.newCategory")}
					fieldLabel={t("project.notes.categoryTitle")}
					onCreate={addCategory}
				/>
			}
		>
			<div className="space-y-3">
				{shown.map((category) => {
					const path = categoryPath(category.name);
					const isExpanded = visible !== null || !collapsed.has(path);
					return (
						<section key={category.name} aria-label={category.title}>
							<div className="flex items-center">
								<EditableTitle
									className="min-w-0 flex-1"
									title={category.title}
									label={t("project.notes.categoryTitle")}
									shouldFocus={focusTarget === path}
									onFocused={clearFocusTarget}
									onRename={(title) =>
										run(renameCategory(category.name, title))
									}
									onDelete={() => askDeleteCategory(category)}
								>
									{(buttonProps) => (
										<button
											type="button"
											className="flex min-w-0 flex-1 items-center gap-x-1 self-stretch text-left"
											aria-expanded={isExpanded}
											onClick={() => {
												// Un filtre déplie tout, sans changer ce réglage.
												if (visible === null) toggle(path, !isExpanded);
											}}
											{...buttonProps}
										>
											<HugeiconsIcon
												icon={ChevronRightIcon}
												size={16}
												className={cn("shrink-0", isExpanded && "rotate-90")}
											/>
											<span className="truncate font-semibold">
												{category.title}
											</span>
											<span className="px-1 text-foreground/95">
												{category.notes.length}
											</span>
										</button>
									)}
								</EditableTitle>
								<Button
									square
									size="sm"
									variant="ghost"
									aria-label={t("project.notes.newNoteIn", {
										title: category.title,
									})}
									title={t("project.notes.newNote")}
									onClick={() => {
										toggle(path, true);
										setAdding(category.name);
									}}
								>
									<HugeiconsIcon icon={Add01Icon} size={16} />
								</Button>
							</div>
							{isExpanded && (
								<ul className="pl-3">
									{category.notes
										.filter(({ filePath }) => isVisible(filePath))
										.map((note) => (
											<li key={note.filePath}>
												<EditableTitle
													title={note.title}
													label={t("project.notes.noteTitle")}
													shouldFocus={focusTarget === note.filePath}
													onFocused={clearFocusTarget}
													onRename={(title) =>
														run(renameNote(note.filePath, title))
													}
													onDelete={() => setDeletion({ kind: "note", note })}
													end={
														<WordCount files={[note]} fileCounts={fileCounts} />
													}
												>
													{(buttonProps) => (
														<DocumentButton
															path={note.filePath}
															title={note.title}
															buttonProps={buttonProps}
														/>
													)}
												</EditableTitle>
											</li>
										))}
									{adding === category.name && (
										<li className="flex min-h-[28px] items-center px-1">
											<TitleInput
												title=""
												label={t("project.notes.noteTitle")}
												onEnd={(title, fromKeyboard) => {
													setAdding(null);
													if (title !== null) addNote(category.name, title);
													else if (fromKeyboard) setFocusTarget(path);
												}}
											/>
										</li>
									)}
								</ul>
							)}
						</section>
					);
				})}
			</div>
			{deletion?.kind === "note" && (
				<DeleteDialog
					title={t("project.notes.deleteNote.title", {
						title: deletion.note.title,
					})}
					description={t("project.notes.deleteNote.description")}
					confirmLabel={t("project.notes.deleteNote.confirm")}
					onConfirm={confirmDeletion}
					onClose={() => setDeletion(null)}
				/>
			)}
			{deletion?.kind === "category" && (
				<DeleteDialog
					title={t("project.notes.deleteCategory.title", {
						title: deletion.category.title,
					})}
					description={t("project.notes.deleteCategory.description", {
						count: deletion.entries.filter(({ isDirectory }) => !isDirectory)
							.length,
					})}
					entries={deletion.entries.map(({ path, isDirectory }) => {
						if (isDirectory) return { id: path, label: `${path}/` };
						const filePath = categoryPath(deletion.category.name, path);
						const note = deletion.category.notes.find(
							(note) => note.filePath === filePath,
						);
						return {
							id: path,
							label: note ? `${note.title} (${path})` : path,
						};
					})}
					confirmLabel={t("project.notes.deleteCategory.confirm")}
					onConfirm={confirmDeletion}
					onClose={() => setDeletion(null)}
				/>
			)}
		</PanelList>
	);
}

/** Chemin du voisin qui reçoit le focus après une suppression, null s'il n'y en a pas. */
function focusAfter(
	deletion: Deletion,
	categories: NoteCategory[],
): string | null {
	if (deletion.kind === "category") {
		const index = categories.findIndex(
			({ name }) => name === deletion.category.name,
		);
		const next = categories[index + 1] ?? categories[index - 1];
		return next ? categoryPath(next.name) : null;
	}
	const { filePath } = deletion.note;
	for (const { name, notes } of categories) {
		const index = notes.findIndex((note) => note.filePath === filePath);
		if (index === -1) continue;
		const next = notes[index + 1] ?? notes[index - 1];
		return next?.filePath ?? categoryPath(name);
	}
	return null;
}

export { NotesSection };
