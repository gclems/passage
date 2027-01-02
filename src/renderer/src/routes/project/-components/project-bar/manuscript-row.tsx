import { type SyntheticEvent, useRef, useState } from "react";

import type { ItemInstance } from "@headless-tree/core";
import {
	ChevronRightIcon,
	MoreHorizontalIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { Direction, Position } from "@shared/manuscript-operations";
import { useTranslation } from "react-i18next";
import { Button, cn, Menu } from "shanty-ui";

import { MissingMark } from "@/routes/project/-components/project-bar/document-button";
import {
	ROW_CLASS,
	RowEnd,
	WordCount,
} from "@/routes/project/-components/project-bar/row";
import { rowCommand } from "@/routes/project/-components/project-bar/row-command";
import { TitleInput } from "@/routes/project/-components/project-bar/title-input";
import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import type { FileCounts } from "@/routes/project/-hooks/count-files";
import {
	flattenNodes,
	type ManuscriptNode,
	NODE_TYPES,
	type NodeType,
} from "@/routes/project/-hooks/use-books";
import { useWords } from "@/routes/project/-hooks/use-counts";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useIsUnsaved } from "@/stores/open-documents";

/** Décalage d'un niveau, en pixels. */
export const INDENT = 22;

export type RowActions = {
	open: (node: ManuscriptNode) => void;
	create: (type: NodeType, position: Position) => void;
	startRenaming: (node: ManuscriptNode) => void;
	/** null : le titre n'est pas changé. refocus : rendre le focus à la ligne. */
	endRenaming: (
		node: ManuscriptNode,
		title: string | null,
		refocus: boolean,
	) => void;
	shift: (node: ManuscriptNode, direction: Direction) => void;
	trash: (node: ManuscriptNode) => void;
	removeMissing: (node: ManuscriptNode) => void;
};

/** false pour un événement d'un bouton, du champ, ou du menu (dans un portail). */
function isOwnEvent({ target, currentTarget }: SyntheticEvent): boolean {
	return (
		target instanceof Element &&
		currentTarget.contains(target) &&
		target.closest("button, input") === null
	);
}

/** Élément de l'arborescence du manuscrit. */
function ManuscriptRow({
	item,
	isRenaming,
	isFiltered,
	fileCounts,
	actions,
}: {
	item: ItemInstance<ManuscriptNode>;
	isRenaming: boolean;
	/** true si des lignes sont masquées : on ne peut alors ni ordonner ni replier. */
	isFiltered: boolean;
	fileCounts: FileCounts;
	actions: RowActions;
}) {
	const { t } = useTranslation();
	const [menuOpened, setMenuOpened] = useState(false);
	const node = item.getItemData();
	const isActive = useActiveDocumentStore(
		(state) => state.activeDocument === node.filePath,
	);
	const isUnsaved = useIsUnsaved(node.filePath);
	const words = useWords(flattenNodes([node]), fileCounts);
	const isFocused = item.isFocused();
	const { level } = item.getItemMeta();

	function onKeyDown(event: React.KeyboardEvent): void {
		const command = isOwnEvent(event) ? rowCommand(event) : null;
		if (command === null) return;
		event.preventDefault();
		if (command === "none") return;
		if (command === "rename") actions.startRenaming(node);
		else if (command === "open") actions.open(node);
		else if (command === "trash") actions.trash(node);
		else if (!isFiltered) actions.shift(node, command);
	}

	return (
		<div
			{...item.getProps()}
			role="treeitem"
			tabIndex={isFocused ? 0 : -1}
			className={cn(
				ROW_CLASS,
				"relative",
				"outline-none focus-visible:ring-2 focus-visible:ring-accent-foreground focus-visible:ring-inset",
				isActive && "bg-foreground/10 font-semibold hover:bg-foreground/10",
				item.isUnorderedDragTarget() && "bg-accent",
			)}
			style={{ paddingLeft: level * INDENT }}
			data-path={node.filePath}
			title={`${t(`project.structure.types.${node.type}`)} : ${node.title}`}
			aria-label={[
				node.title,
				node.missing && t("project.structure.missing"),
				isUnsaved && t("project.unsaved"),
				words !== null && t("project.panel.words", { count: words }),
			]
				.filter(Boolean)
				.join(", ")}
			aria-selected={isActive}
			draggable={!isRenaming && !isFiltered}
			onFocus={({ target, currentTarget }) => {
				if (target === currentTarget && !isFocused) item.setFocused();
			}}
			onClick={(event) => {
				if (!isOwnEvent(event)) return;
				item.setFocused();
				actions.open(node);
			}}
			onDoubleClick={(event) => {
				if (isOwnEvent(event)) actions.startRenaming(node);
			}}
			onContextMenu={(event) => {
				if (!isOwnEvent(event)) return;
				event.preventDefault();
				item.setFocused();
				setMenuOpened(true);
			}}
			onKeyDown={onKeyDown}
		>
			{Array.from({ length: level }, (_, parent) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: un filet par niveau
					key={parent}
					aria-hidden
					className="absolute inset-y-0 w-px bg-foreground/20"
					style={{ left: (parent + 0.5) * INDENT }}
				/>
			))}
			{item.isFolder() ? (
				<button
					type="button"
					tabIndex={-1}
					className="flex h-[22px] w-[22px] shrink-0 items-center justify-center"
					disabled={isFiltered}
					aria-label={t(
						item.isExpanded()
							? "project.structure.collapse"
							: "project.structure.expand",
					)}
					onClick={() => (item.isExpanded() ? item.collapse() : item.expand())}
				>
					<HugeiconsIcon
						icon={ChevronRightIcon}
						size={16}
						className={cn(item.isExpanded() && "rotate-90")}
					/>
				</button>
			) : (
				<span className="w-[22px] shrink-0" />
			)}
			{isRenaming ? (
				<TitleInput
					title={node.title}
					onEnd={(title, refocus) => actions.endRenaming(node, title, refocus)}
				/>
			) : (
				<span className="flex min-w-0 flex-1 items-center gap-x-1 pl-1">
					<span
						className={cn(
							"truncate",
							node.missing && "line-through opacity-70",
						)}
					>
						{node.title}
					</span>
					<UnsavedMark path={node.filePath} />
					{node.missing && <MissingMark />}
				</span>
			)}
			<RowEnd
				menu={
					<RowMenu
						item={item}
						isFiltered={isFiltered}
						actions={actions}
						opened={menuOpened}
						onOpenedChange={setMenuOpened}
						tabIndex={isFocused ? 0 : -1}
					/>
				}
			>
				<WordCount words={words} />
			</RowEnd>
		</div>
	);
}

function RowMenu({
	item,
	isFiltered,
	actions,
	opened,
	onOpenedChange,
	tabIndex,
}: {
	item: ItemInstance<ManuscriptNode>;
	isFiltered: boolean;
	actions: RowActions;
	opened: boolean;
	onOpenedChange: (opened: boolean) => void;
	tabIndex: number;
}) {
	const { t } = useTranslation();
	// Renommer et créer donnent le focus à un champ, que le menu ne doit pas
	// reprendre en se fermant.
	const editsTitle = useRef(false);
	const node = item.getItemData();
	const { level, posInSet, setSize } = item.getItemMeta();
	const disabled = "data-disabled:opacity-50";

	function create(type: NodeType, position: Position): void {
		editsTitle.current = true;
		actions.create(type, position);
	}

	const shifts = [
		{ direction: "up", label: "moveUp", isPossible: posInSet > 0 },
		{
			direction: "down",
			label: "moveDown",
			isPossible: posInSet < setSize - 1,
		},
		{ direction: "indent", label: "indent", isPossible: posInSet > 0 },
		{ direction: "outdent", label: "outdent", isPossible: level > 0 },
	] as const;

	return (
		<Menu
			open={opened}
			onOpenChange={(opened) => {
				if (opened) editsTitle.current = false;
				onOpenedChange(opened);
			}}
		>
			<Menu.Trigger
				tabIndex={tabIndex}
				aria-label={t("project.structure.actions", { title: node.title })}
				render={<Button square size="sm" variant="ghost" />}
			>
				<HugeiconsIcon icon={MoreHorizontalIcon} size={16} />
			</Menu.Trigger>
			<Menu.Popup
				finalFocus={() => (editsTitle.current ? false : item.getElement())}
			>
				{node.type === "part" && (
					<Menu.Item
						onClick={() => create("chapter", { place: "inside", id: node.id })}
					>
						{t("project.structure.addChapterInside")}
					</Menu.Item>
				)}
				<Menu.Item
					onClick={() => create("scene", { place: "inside", id: node.id })}
				>
					{t("project.structure.addSceneInside")}
				</Menu.Item>
				{NODE_TYPES.map((type) => (
					<Menu.Item
						key={type}
						onClick={() => create(type, { place: "after", id: node.id })}
					>
						{t(`project.structure.addAfter.${type}`)}
					</Menu.Item>
				))}
				<Menu.Separator />
				<Menu.Item
					className={disabled}
					disabled={node.missing}
					onClick={() => {
						editsTitle.current = true;
						actions.startRenaming(node);
					}}
				>
					{t("project.structure.rename")}
				</Menu.Item>
				{shifts.map(({ direction, label, isPossible }) => (
					<Menu.Item
						key={direction}
						className={disabled}
						disabled={!isPossible || isFiltered}
						onClick={() => actions.shift(node, direction)}
					>
						{t(`project.structure.${label}`)}
					</Menu.Item>
				))}
				<Menu.Separator />
				{node.missing && (
					<Menu.Item onClick={() => actions.removeMissing(node)}>
						{t("project.structure.removeMissing")}
					</Menu.Item>
				)}
				<Menu.Item color="destructive" onClick={() => actions.trash(node)}>
					{t("project.structure.moveToTrash")}
				</Menu.Item>
			</Menu.Popup>
		</Menu>
	);
}

export { ManuscriptRow };
