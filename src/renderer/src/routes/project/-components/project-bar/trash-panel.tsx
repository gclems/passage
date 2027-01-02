import { useState } from "react";

import { Cancel01Icon, Undo02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { restoreEntry } from "@shared/manuscript-operations";
import { useTranslation } from "react-i18next";
import { AlertDialog, Button, Toast } from "shanty-ui";

import { DocumentButton } from "@/routes/project/-components/project-bar/document-button";
import { PanelList } from "@/routes/project/-components/project-bar/panel-list";
import { ROW_CLASS } from "@/routes/project/-components/project-bar/row";
import {
	emptyTrash,
	removeMissingDocument,
	updateManuscript,
} from "@/routes/project/-hooks/manuscript-files";
import {
	type Book,
	flattenNodes,
	type ManuscriptNode,
} from "@/routes/project/-hooks/use-books";
import { useRunStructure } from "@/routes/project/-hooks/use-run-structure";

/** Documents supprimés du tome. Leurs fichiers restent dans son dossier. */
function TrashPanel({
	book,
	visible,
	footer,
}: {
	book: Book;
	visible: ReadonlySet<string> | null;
	footer: HTMLElement | null;
}) {
	const { t } = useTranslation();

	return (
		<PanelList
			title={t("project.categories.trash", {
				total: flattenNodes(book.trash).length,
			})}
			isEmpty={
				visible !== null &&
				!book.trash.some(({ filePath }) => visible.has(filePath))
			}
			footer={footer}
			action={<EmptyTrashButton book={book} />}
		>
			<TrashList book={book} nodes={book.trash} visible={visible} />
		</PanelList>
	);
}

function TrashList({
	book,
	nodes,
	visible,
}: {
	book: Book;
	nodes: ManuscriptNode[];
	visible: ReadonlySet<string> | null;
}) {
	const { t } = useTranslation();
	const run = useRunStructure();
	const shown = nodes.filter(({ filePath }) => visible?.has(filePath) ?? true);

	return (
		<ul>
			{shown.map(({ id, filePath, title, missing, children }) => {
				const label = missing
					? t("project.structure.removeMissing")
					: t("project.structure.restore", { title });
				return (
					<li key={id}>
						<div className={ROW_CLASS}>
							<DocumentButton path={filePath} title={title} missing={missing} />
							<Button
								square
								size="sm"
								variant="ghost"
								aria-label={label}
								title={label}
								onClick={() =>
									run(
										missing
											? removeMissingDocument(book.name, id)
											: updateManuscript(book.name, (manuscript) =>
													restoreEntry(manuscript, id),
												),
									)
								}
							>
								<HugeiconsIcon
									icon={missing ? Cancel01Icon : Undo02Icon}
									size={16}
								/>
							</Button>
						</div>
						{children.length > 0 && (
							<div className="pl-4">
								<TrashList book={book} nodes={children} visible={visible} />
							</div>
						)}
					</li>
				);
			})}
		</ul>
	);
}

function EmptyTrashButton({ book }: { book: Book }) {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();
	const run = useRunStructure();
	// Documents montrés à l'ouverture du dialogue : on ne supprime que ceux-là.
	const [documents, setDocuments] = useState<ManuscriptNode[]>([]);
	const [opened, setOpened] = useState(false);

	async function confirm(): Promise<void> {
		setOpened(false);
		const result = await run(
			emptyTrash(
				book.name,
				documents.map(({ id }) => id),
			),
		);
		if (!result) return;
		for (const reason of ["failed", "shared"] as const) {
			const titles = documents
				.filter(({ id }) => result[reason].includes(id))
				.map(({ title }) => title)
				.join(", ");
			if (titles === "") continue;
			add({
				type: "error",
				title: t(`project.structure.emptyTrash.${reason}`, { titles }),
			});
		}
	}

	return (
		<>
			<Button
				size="sm"
				variant="ghost"
				onClick={() => {
					setDocuments(flattenNodes(book.trash));
					setOpened(true);
				}}
			>
				{t("project.structure.emptyTrash.action")}
			</Button>
			<AlertDialog open={opened} onOpenChange={setOpened}>
				<AlertDialog.Popup>
					<AlertDialog.Title>
						{t("project.structure.emptyTrash.title")}
					</AlertDialog.Title>
					<AlertDialog.Body>
						<p>
							{t("project.structure.emptyTrash.description", {
								count: documents.length,
							})}
						</p>
						<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
							{documents.map(({ id, title }) => (
								<li key={id}>{title}</li>
							))}
						</ul>
					</AlertDialog.Body>
					<AlertDialog.Footer>
						<AlertDialog.CloseButton>
							{t("common.cancel")}
						</AlertDialog.CloseButton>
						<Button color="destructive" onClick={confirm}>
							{t("project.structure.emptyTrash.confirm")}
						</Button>
					</AlertDialog.Footer>
				</AlertDialog.Popup>
			</AlertDialog>
		</>
	);
}

export { TrashPanel };
