import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ScrollArea } from "shanty-ui";

/** Liste du panneau, seule à défiler, avec son action dans le pied du panneau. */
function PanelList({
	title,
	isEmpty,
	footer,
	action,
	children,
}: {
	title?: string;
	/** true si aucun titre ne correspond au filtre. */
	isEmpty: boolean;
	/** Pied du panneau, null si une autre liste est affichée. */
	footer: HTMLElement | null;
	action?: React.ReactNode;
	children: React.ReactNode;
}) {
	const { t } = useTranslation();

	return (
		<>
			{title && <h2 className="px-4.5 pt-2.5 font-semibold">{title}</h2>}
			<ScrollArea vertical className="min-h-0 flex-1">
				<div className="py-2.5 pr-1 pl-2.5">
					{isEmpty && (
						<p role="status" className="px-2 text-foreground/95">
							{t("project.panel.noMatch")}
						</p>
					)}
					{children}
				</div>
			</ScrollArea>
			{footer && createPortal(action, footer)}
		</>
	);
}

export { PanelList };
