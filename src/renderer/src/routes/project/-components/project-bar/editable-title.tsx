import { useEffect, useRef, useState } from "react";

import { cn } from "shanty-ui";

import { ActionsMenu } from "@/routes/project/-components/project-bar/actions-menu";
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
 * Titre d'une note ou d'une catégorie, qu'on renomme en place (double-clic, F2
 * ou menu) ou supprime (Suppr ou menu).
 */
function EditableTitle({
	title,
	label,
	shouldFocus,
	onFocused,
	onRename,
	onDelete,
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
		<div className={cn("group flex min-h-8 items-center gap-x-1", className)}>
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
							if (command === "rename") setIsRenaming(true);
							else if (command === "trash") onDelete();
							else return;
							event.preventDefault();
						},
						onDoubleClick: () => setIsRenaming(true),
						onContextMenu: (event) => {
							event.preventDefault();
							setMenuOpened(true);
						},
					})}
					<ActionsMenu
						title={title}
						opened={menuOpened}
						onOpenedChange={setMenuOpened}
						onRename={() => setIsRenaming(true)}
						onDelete={onDelete}
						getFocusTarget={() => button.current}
					/>
				</>
			)}
		</div>
	);
}

export { EditableTitle };
