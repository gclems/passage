import { useRef } from "react";

import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "react-i18next";
import { Button, cn, Menu } from "shanty-ui";

/** Menu « … » d'une note ou d'une catégorie. S'ouvre aussi au clic droit. */
function ActionsMenu({
	title,
	opened,
	onOpenedChange,
	onRename,
	onDelete,
	getFocusTarget,
}: {
	title: string;
	opened: boolean;
	onOpenedChange: (opened: boolean) => void;
	onRename: () => void;
	onDelete: () => void;
	/** Élément qui reçoit le focus à la fermeture. */
	getFocusTarget: () => HTMLElement | null;
}) {
	const { t } = useTranslation();
	// Renommer donne le focus à un champ, que le menu ne doit pas reprendre.
	const isRenaming = useRef(false);

	return (
		<Menu
			open={opened}
			onOpenChange={(opened) => {
				if (opened) isRenaming.current = false;
				onOpenedChange(opened);
			}}
		>
			<Menu.Trigger
				aria-label={t("project.structure.actions", { title })}
				className={cn(
					!opened &&
						"opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100",
				)}
				render={<Button square size="sm" variant="ghost" />}
			>
				<HugeiconsIcon icon={MoreHorizontalIcon} size={16} />
			</Menu.Trigger>
			<Menu.Popup
				finalFocus={() => (isRenaming.current ? false : getFocusTarget())}
			>
				<Menu.Item
					onClick={() => {
						isRenaming.current = true;
						onRename();
					}}
				>
					{t("project.structure.rename")}
				</Menu.Item>
				<Menu.Item color="destructive" onClick={onDelete}>
					{t("project.notes.delete")}
				</Menu.Item>
			</Menu.Popup>
		</Menu>
	);
}

export { ActionsMenu };
