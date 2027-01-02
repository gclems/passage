import { type ComponentProps, useEffect, useState } from "react";

import { SidebarLeftIcon, SidebarRightIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "react-i18next";
import { Button, cn, Tooltip } from "shanty-ui";

import { watchLateSaves } from "@/routes/project/-hooks/late-saves";
import { useFocusModeStore, useIsToolBarShown } from "@/stores/focus-mode";

/** En mode concentration, remplace la barre d'outils : les barres, et comment en sortir. */
function FocusModeBar() {
	const { t } = useTranslation();
	const { projectBarShown, toggleProjectBar, toggleToolBar, setEnabled } =
		useFocusModeStore();
	const isToolBarShown = useIsToolBarShown();

	// Le toast d'un échec disparaît, et la marque « * » est masquée : sans ce
	// rappel, on pourrait écrire longtemps sans savoir que rien n'est enregistré.
	const [isLate, setIsLate] = useState(false);
	useEffect(() => watchLateSaves(setIsLate), []);

	return (
		<div
			data-focus-mode-bar
			className={cn(
				// Largeur de la fenêtre, même si la page, plus large, en dépasse.
				"flex w-screen shrink-0 items-center gap-x-4 self-start px-6 py-[4px] text-xs",
				// Entre les barres affichées.
				projectBarShown && "pl-[calc(var(--sidebar-overlay-width)+1.5rem)]",
				isToolBarShown && "pr-[calc(var(--sidebar-overlay-width)+1.5rem)]",
			)}
		>
			<BarButton
				icon={SidebarLeftIcon}
				label={t("project.editor.projectBar")}
				isShown={projectBarShown}
				onClick={toggleProjectBar}
			/>
			<p role="status" className="flex-1 text-right text-destructive">
				{isLate && t("project.editor.unsaved")}
			</p>
			<Button size="sm" variant="ghost" onClick={() => setEnabled(false)}>
				{t("project.editor.leaveFocusMode")}
			</Button>
			<BarButton
				icon={SidebarRightIcon}
				label={t("project.editor.toolBar")}
				isShown={isToolBarShown}
				onClick={toggleToolBar}
			/>
		</div>
	);
}

/** Affiche ou masque une barre latérale. Effacé tant qu'on ne le cherche pas. */
function BarButton({
	icon,
	label,
	isShown,
	onClick,
}: {
	icon: ComponentProps<typeof HugeiconsIcon>["icon"];
	label: string;
	isShown: boolean;
	onClick: () => void;
}) {
	return (
		<Tooltip
			content={label}
			render={
				<Button
					square
					size="sm"
					variant="ghost"
					aria-label={label}
					aria-expanded={isShown}
					// « ! » : sinon le bouton pâlit l'icône au survol, et la rapetisse.
					className="size-[24px] p-0 opacity-75 transition-opacity hover:text-inherit! hover:opacity-100 focus-visible:opacity-100"
					// Le texte garde le focus et sa sélection.
					onMouseDown={(event) => event.preventDefault()}
					onClick={onClick}
				/>
			}
		>
			<HugeiconsIcon icon={icon} className="size-[18px]! shrink-0" />
		</Tooltip>
	);
}

export { FocusModeBar };
