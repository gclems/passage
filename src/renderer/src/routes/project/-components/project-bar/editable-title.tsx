import { useEffect, useRef, useState } from "react";

import { cn } from "shanty-ui";

import { ActionsMenu } from "@/routes/project/-components/project-bar/actions-menu";
import {
	ROW_CLASS,
	RowEnd,
} from "@/routes/project/-components/project-bar/row";
import { rowCommand } from "@/routes/project/-components/project-bar/row-command";
import { TitleInput } from "@/routes/project/-components/project-bar/title-input";

/** Gestionnaires et référence à donner au bouton qui porte le titre. */
export type TitleButtonProps = {
	ref: React.Ref<HTMLButtonElement>;
	onKeyDown: (event: React.KeyboardEvent) => void;
	onDoubleClick: () => void;
	onContextMenu: (event: React.MouseEvent) => void;
};

/**
 * Titre d'une note, d'une catégorie ou d'un tome, qu'on renomme en place (double-clic, F2
 * ou menu) ou supprime (Suppr ou menu).
 */
function EditableTitle({
	title,
	label,
	shouldFocus,
	onFocused,
	onRename,
	onDelete,
	canRename = true,
	deleteLabel,
	onShift,
	menuItems,
	end,
	className,
	children,
}: {
	title: string;
	/** Nom du champ de saisie. */
	label: string;
	/** Prend le focus, dès que le titre est affiché. */
	shouldFocus: boolean;
	onFocused: () => void;
	onRename: (title: string) => void;
	onDelete: () => void;
	canRename?: boolean;
	/** « Supprimer… » par défaut. */
	deleteLabel?: string;
	/** Alt+flèche vers le haut ou le bas. */
	onShift?: (direction: "up" | "down") => void;
	/** Autres actions du menu. */
	menuItems?: React.ReactNode;
	/** Affiché au bout de la ligne, à la place du menu. */
	end?: React.ReactNode;
	className?: string;
	children: (props: TitleButtonProps) => React.ReactNode;
}) {
	const [isRenaming, setIsRenaming] = useState(false);
	const [menuOpened, setMenuOpened] = useState(false);
	const [refocus, setRefocus] = useState(false);
	const button = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (isRenaming || !(shouldFocus || refocus)) return;
		button.current?.focus();
		setRefocus(false);
		if (shouldFocus) onFocused();
	}, [isRenaming, shouldFocus, refocus, onFocused]);

	return (
		<div className={cn(ROW_CLASS, className)}>
			{isRenaming ? (
				<TitleInput
					title={title}
					label={label}
					onEnd={(title, fromKeyboard) => {
						setIsRenaming(false);
						setRefocus(fromKeyboard);
						if (title !== null) onRename(title);
					}}
				/>
			) : (
				<>
					{children({
						ref: button,
						onKeyDown: (event) => {
							const command = rowCommand(event);
							if (command === "rename" && canRename) setIsRenaming(true);
							else if (command === "trash") onDelete();
							else if (onShift && (command === "up" || command === "down"))
								onShift(command);
							else return;
							event.preventDefault();
						},
						onDoubleClick: () => setIsRenaming(canRename),
						onContextMenu: (event) => {
							event.preventDefault();
							setMenuOpened(true);
						},
					})}
					<RowEnd
						menu={
							<ActionsMenu
								title={title}
								opened={menuOpened}
								onOpenedChange={setMenuOpened}
								canRename={canRename}
								onRename={() => setIsRenaming(true)}
								onDelete={onDelete}
								deleteLabel={deleteLabel}
								getFocusTarget={() => button.current}
							>
								{menuItems}
							</ActionsMenu>
						}
					>
						{end}
					</RowEnd>
				</>
			)}
		</div>
	);
}

export { EditableTitle };
