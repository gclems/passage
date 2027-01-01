import { useCallback, useState } from "react";

import { useTranslation } from "react-i18next";

import { Category } from "@/routes/project/-components/project-bar/category";
import { DeleteDialog } from "@/routes/project/-components/project-bar/delete-dialog";
import { DocumentButton } from "@/routes/project/-components/project-bar/document-button";
import { EditableTitle } from "@/routes/project/-components/project-bar/editable-title";
import { NewItem } from "@/routes/project/-components/project-bar/new-item";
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
import type { Note, NoteCategory } from "@/routes/project/-hooks/use-notes";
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
function NotesSection({ categories }: { categories: NoteCategory[] }) {
	const { t } = useTranslation();
	const run = useRunStructure();
	const setActiveDocument = useActiveDocumentStore(
		(state) => state.setActiveDocument,
	);
	/** Noms des catégories dépliées. */
	const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
	/** Chemin de la note ou de la catégorie qui doit recevoir le focus. */
	const [focusTarget, setFocusTarget] = useState<string | null>(null);
	const clearFocusTarget = useCallback(() => setFocusTarget(null), []);
	const [deletion, setDeletion] = useState<Deletion | null>(null);

	function toggle(name: string, isExpanded: boolean): void {
		setExpanded((names) => {
			const next = new Set(names);
			if (isExpanded) next.add(name);
			else next.delete(name);
			return next;
		});
	}

	async function addCategory(title: string): Promise<void> {
		const name = await run(createCategory(title));
		if (name === null) return;
		toggle(name, true);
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
		<>
			{categories.map((category) => {
				const path = categoryPath(category.name);
				return (
					<Category
						key={category.name}
						expanded={expanded.has(category.name)}
						onExpandedChange={(isExpanded) => toggle(category.name, isExpanded)}
						renderHeader={(renderButton) => (
							<EditableTitle
								title={category.title}
								label={t("project.notes.categoryTitle")}
								shouldFocus={focusTarget === path}
								onFocused={clearFocusTarget}
								onRename={(title) => run(renameCategory(category.name, title))}
								onDelete={() => askDeleteCategory(category)}
							>
								{renderButton}
							</EditableTitle>
						)}
						title={category.title}
					>
						<ul>
							{category.notes.map((note) => (
								<li key={note.filePath}>
									<EditableTitle
										className="px-1"
										title={note.title}
										label={t("project.notes.noteTitle")}
										shouldFocus={focusTarget === note.filePath}
										onFocused={clearFocusTarget}
										onRename={(title) => run(renameNote(note.filePath, title))}
										onDelete={() => setDeletion({ kind: "note", note })}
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
						</ul>
						<NewItem
							label={t("project.notes.newNote")}
							fieldLabel={t("project.notes.noteTitle")}
							onCreate={(title) => addNote(category.name, title)}
						/>
					</Category>
				);
			})}
			<NewItem
				label={t("project.notes.newCategory")}
				fieldLabel={t("project.notes.categoryTitle")}
				onCreate={addCategory}
			/>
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
		</>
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
