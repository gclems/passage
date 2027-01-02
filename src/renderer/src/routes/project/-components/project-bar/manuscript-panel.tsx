import { useEffect, useMemo, useRef, useState } from "react";

import {
	type DragTarget,
	dragAndDropFeature,
	hotkeysCoreFeature,
	syncDataLoaderFeature,
} from "@headless-tree/core";
import { useTree } from "@headless-tree/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	moveEntry,
	type Position,
	shiftEntry,
	trashEntry,
} from "@shared/manuscript-operations";
import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import {
	INDENT,
	ManuscriptRow,
	type RowActions,
} from "@/routes/project/-components/project-bar/manuscript-row";
import {
	createDocument,
	removeMissingDocument,
	renameManuscriptDocument,
	updateManuscript,
} from "@/routes/project/-hooks/manuscript-files";
import {
	type Book,
	flattenNodes,
	type ManuscriptNode,
	type NodeType,
} from "@/routes/project/-hooks/use-books";
import { useRunStructure } from "@/routes/project/-hooks/use-run-structure";
import { useActiveDocumentStore } from "@/stores/active-document";

// Les éléments sont désignés par le chemin de leur fichier, qui n'est jamais « / ».
const ROOT = "/";
const ROOT_NODE: ManuscriptNode = {
	id: ROOT,
	filePath: ROOT,
	title: "",
	type: "part",
	labels: [],
	missing: false,
	body: null,
	children: [],
};

/** Arborescence du tome, où créer, renommer, déplacer et supprimer. */
function ManuscriptPanel({ book }: { book: Book }) {
	const { t } = useTranslation();
	const run = useRunStructure();
	const setActiveDocument = useActiveDocumentStore(
		(state) => state.setActiveDocument,
	);
	/** Chemin du document dont on modifie le titre. */
	const [renaming, setRenaming] = useState<string | null>(null);
	const [focused, setFocused] = useState<string | null>(null);
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
	const newButton = useRef<HTMLButtonElement>(null);
	const hadFocus = useRef(false);

	const nodes = useMemo(
		() =>
			new Map(
				[
					{ ...ROOT_NODE, children: book.nodes },
					...flattenNodes(book.nodes),
				].map((node) => [node.filePath, node]),
			),
		[book.nodes],
	);
	const folders = useMemo(
		() =>
			[...nodes.values()]
				.filter(({ children }) => children.length > 0)
				.map(({ filePath }) => filePath),
		[nodes],
	);
	// Une nouvelle liste à chaque changement de nodes : c'est elle qui fait
	// recalculer les lignes de l'arbre.
	const expandedItems = useMemo(
		() => folders.filter((path) => !collapsed.has(path)),
		[folders, collapsed],
	);
	const getNode = (path: string) => nodes.get(path) ?? ROOT_NODE;

	const tree = useTree<ManuscriptNode>({
		rootItemId: ROOT,
		features: [syncDataLoaderFeature, hotkeysCoreFeature, dragAndDropFeature],
		dataLoader: {
			getItem: getNode,
			getChildren: (path) =>
				getNode(path).children.map(({ filePath }) => filePath),
		},
		getItemName: (item) => item.getItemData().title,
		isItemFolder: (item) => item.getItemData().children.length > 0,
		state: {
			expandedItems,
			// Le document qui avait le focus a pu disparaître.
			focusedItem: focused !== null && nodes.has(focused) ? focused : null,
		},
		setExpandedItems: (update) => {
			const expanded = new Set(
				typeof update === "function" ? update(expandedItems) : update,
			);
			setCollapsed(new Set(folders.filter((path) => !expanded.has(path))));
		},
		setFocusedItem: setFocused,
		indent: INDENT,
		// Tout document peut avoir des enfants. La bibliothèque refuse déjà de
		// déposer un élément dans sa propre descendance.
		canDrop: () => true,
		onDrop: async ([item], target) => {
			const position = toPosition(target);
			if (position.place === "inside") expand(position.id);
			const { id } = item.getItemData();
			await run(
				updateManuscript(book.name, (manuscript) =>
					moveEntry(manuscript, id, position),
				),
			);
		},
	});
	const items = tree.getItems();

	// Déplacer ou supprimer une ligne peut lui faire perdre le focus.
	// biome-ignore lint/correctness/useExhaustiveDependencies: à chaque nouvelle liste
	useEffect(() => {
		if (!hadFocus.current || document.activeElement !== document.body) return;
		if (tree.getItems().length > 0) tree.updateDomFocus();
		else newButton.current?.focus();
	}, [nodes]);

	/** Déplie un document qui va recevoir un enfant. */
	function expand(id: string): void {
		const path = [...nodes.values()].find((node) => node.id === id)?.filePath;
		setCollapsed(
			(collapsed) => new Set([...collapsed].filter((other) => other !== path)),
		);
	}

	const actions: RowActions = {
		open: ({ filePath, missing }) => {
			if (!missing) setActiveDocument(filePath);
		},
		create: async (type: NodeType, position: Position) => {
			if (position.place === "inside") expand(position.id);
			const title = t(`project.structure.newTitles.${type}`);
			const path = await run(
				createDocument(book.name, { title, type }, position),
			);
			if (path === null) return;
			setActiveDocument(path);
			setFocused(path);
			setRenaming(path);
		},
		startRenaming: ({ filePath, missing }) => {
			if (missing) return;
			setFocused(filePath);
			setRenaming(filePath);
		},
		endRenaming: ({ id }, title, refocus) => {
			setRenaming(null);
			if (refocus) tree.updateDomFocus();
			if (title !== null) run(renameManuscriptDocument(book.name, id, title));
		},
		shift: ({ id, filePath }, direction) => {
			const item = tree.getItemInstance(filePath);
			if (direction === "indent") {
				const { posInSet } = item.getItemMeta();
				const previous = item.getParent()?.getChildren()[posInSet - 1];
				if (previous) expand(previous.getItemData().id);
			}
			run(
				updateManuscript(book.name, (manuscript) =>
					shiftEntry(manuscript, id, direction),
				),
			);
		},
		trash: ({ id, filePath }) => {
			// Le focus passe à la ligne suivante, ou à défaut à la précédente.
			const index = items.findIndex((item) => item.getId() === filePath);
			const next =
				items.slice(index + 1).find((item) => !item.isDescendentOf(filePath)) ??
				items[index - 1];
			run(
				updateManuscript(book.name, (manuscript) => trashEntry(manuscript, id)),
			).then(() => setFocused(next?.getId() ?? null));
		},
		removeMissing: ({ id }) => {
			run(removeMissingDocument(book.name, id));
		},
	};

	if (book.invalid) {
		return (
			<p role="alert" className="p-2 text-destructive text-sm">
				{book.missing
					? t("project.books.missingHint")
					: t("project.structure.invalidManuscript")}
			</p>
		);
	}

	return (
		<>
			{items.length > 0 && (
				<div
					{...tree.getContainerProps(t("project.categories.manuscript"))}
					role="tree"
					onFocus={() => {
						hadFocus.current = true;
					}}
					onBlur={({ relatedTarget }) => {
						// null aussi quand la ligne est retirée ou déplacée.
						if (relatedTarget) hadFocus.current = false;
					}}
				>
					{items.map((item) => (
						<ManuscriptRow
							key={item.getId()}
							item={item}
							isRenaming={item.getId() === renaming}
							actions={actions}
						/>
					))}
					<div
						style={tree.getDragLineStyle()}
						className="h-0.5 bg-accent-foreground"
					/>
				</div>
			)}
			<Button
				ref={newButton}
				size="sm"
				variant="ghost"
				onClick={() => actions.create("chapter", { place: "end" })}
			>
				<HugeiconsIcon icon={Add01Icon} size={16} />
				{t("project.structure.newTitles.chapter")}
			</Button>
		</>
	);
}

/** Emplacement désigné par un voisin : l'ordre a pu changer sur le disque. */
function toPosition(target: DragTarget<ManuscriptNode>): Position {
	const { id } = target.item.getItemData();
	if (!("childIndex" in target)) {
		return id === ROOT ? { place: "end" } : { place: "inside", id };
	}
	const siblings = target.item.getChildren();
	const next = siblings[target.childIndex];
	if (next) return { place: "before", id: next.getItemData().id };
	const last = siblings[siblings.length - 1];
	if (last) return { place: "after", id: last.getItemData().id };
	return { place: "end" };
}

export { ManuscriptPanel };
