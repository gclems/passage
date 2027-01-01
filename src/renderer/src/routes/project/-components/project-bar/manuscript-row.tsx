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
import { TitleInput } from "@/routes/project/-components/project-bar/title-input";
import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import {
	type ManuscriptNode,
	NODE_TYPES,
	type NodeType,
} from "@/routes/project/-hooks/use-books";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useIsUnsaved } from "@/stores/open-documents";

/** Décalage d'un niveau, en pixels. */
export const INDENT = 16;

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

const ARROWS: Record<string, Direction | undefined> = {
	ArrowUp: "up",
	ArrowDown: "down",
	ArrowRight: "indent",
	ArrowLeft: "outdent",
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
	actions,
}: {
	item: ItemInstance<ManuscriptNode>;
	isRenaming: boolean;
	actions: RowActions;
}) {
	const { t } = useTranslation();
	const [menuOpened, setMenuOpened] = useState(false);
	const node = item.getItemData();
	const isActive = useActiveDocumentStore(
		(state) => state.activeDocument === node.filePath,
	);
	const isUnsaved = useIsUnsaved(node.filePath);
	const isFocused = item.isFocused();

	function onKeyDown(event: React.KeyboardEvent): void {
		if (!isOwnEvent(event) || event.ctrlKey || event.metaKey) return;
		const direction = ARROWS[event.key];
		if (event.altKey) {
			if (!direction) return;
			actions.shift(node, direction);
		} else if (event.key === "F2") {
			actions.startRenaming(node);
		} else if (event.key === "Enter" || event.key === " ") {
			actions.open(node);
		} else if (event.key === "Delete") {
			actions.trash(node);
		} else {
			return;
		}
		event.preventDefault();
	}

	return (
		<div
			{...item.getProps()}
			role="treeitem"
			tabIndex={isFocused ? 0 : -1}
			className={cn(
				"group flex min-h-8 items-center gap-x-1 rounded-md pr-1",
				"outline-none focus-visible:ring-2 focus-visible:ring-accent-foreground focus-visible:ring-inset",
				"hover:bg-accent/50",
				isActive && "font-semibold",
				item.isUnorderedDragTarget() && "bg-accent",
			)}
			style={{ paddingLeft: item.getItemMeta().level * INDENT }}
			title={`${t(`project.structure.types.${node.type}`)} : ${node.title}`}
			aria-label={[
				node.title,
				node.missing && t("project.structure.missing"),
				isUnsaved && t("project.unsaved"),
			]
				.filter(Boolean)
				.join(", ")}
			aria-selected={isActive}
			draggable={!isRenaming}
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
			{item.isFolder() ? (
				<button
					type="button"
					tabIndex={-1}
					className="shrink-0"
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
				<span className="w-4 shrink-0" />
			)}
			{isRenaming ? (
				<TitleInput
					title={node.title}
					onEnd={(title, refocus) => actions.endRenaming(node, title, refocus)}
				/>
			) : (
				<span className="flex min-w-0 flex-1 items-center gap-x-1">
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
			<RowMenu
				item={item}
				actions={actions}
				opened={menuOpened}
				onOpenedChange={setMenuOpened}
				className={cn(
					!menuOpened &&
						!isFocused &&
						"opacity-0 focus-visible:opacity-100 group-hover:opacity-100",
				)}
				tabIndex={isFocused ? 0 : -1}
			/>
		</div>
	);
}

function RowMenu({
	item,
	actions,
	opened,
	onOpenedChange,
	className,
	tabIndex,
}: {
	item: ItemInstance<ManuscriptNode>;
	actions: RowActions;
	opened: boolean;
	onOpenedChange: (opened: boolean) => void;
	className?: string;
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
				className={className}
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
						disabled={!isPossible}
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
