import type { ComponentProps } from "react";

import {
	CancelCircleHalfDotIcon,
	FloppyDiskIcon,
	HierarchySquare02Icon,
	Link01Icon,
	MenuSquareIcon,
	TextAlignCenterIcon,
	TextAlignLeftIcon,
	TextAlignRightIcon,
	TextBoldIcon,
	TextItalicIcon,
	UnderlineIcon,
	Unlink01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button, cn, Menu, ScrollArea, Tooltip } from "shanty-ui";

import { Breadcrumbs } from "@/routes/project/-components/editor/breadcrumbs";
import { useActiveDocument } from "@/routes/project/-hooks/use-active-document";

function Editor() {
	const { t } = useTranslation();

	const activeDocument = useActiveDocument();

	return (
		<div
			className={cn(
				"gap-y-6 pt-6",
				"h-screen w-full overflow-hidden",
				"flex flex-col",
				"items-center",
				"min-w-200",
			)}
		>
			<div
				className={cn(
					"w-full shrink-0 px-12",
					"max-w-7xl",
					"flex items-center justify-between gap-x-2",
				)}
			>
				<ToolsGroup>
					<Menu>
						<Menu.Trigger render={<Button variant="outlined" />}>
							<HugeiconsIcon icon={MenuSquareIcon} />
						</Menu.Trigger>
						<Menu.Popup>
							<Menu.Item render={<Link to="/home" />}>
								{t("project.closeProject")}
							</Menu.Item>
						</Menu.Popup>
					</Menu>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton
						icon={HierarchySquare02Icon}
						tooltip={t("project.editor.metadata")}
					/>
					<ToolButton
						icon={FloppyDiskIcon}
						tooltip={t("project.editor.save")}
					/>
					<ToolButton
						icon={CancelCircleHalfDotIcon}
						tooltip={t("project.editor.reset")}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton
						icon={TextAlignLeftIcon}
						tooltip={t("project.editor.alignLeft")}
					/>
					<ToolButton
						icon={TextAlignCenterIcon}
						tooltip={t("project.editor.alignCenter")}
					/>
					<ToolButton
						icon={TextAlignRightIcon}
						tooltip={t("project.editor.alignRight")}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton icon={TextBoldIcon} tooltip={t("project.editor.bold")} />
					<ToolButton
						icon={TextItalicIcon}
						tooltip={t("project.editor.italic")}
					/>
					<ToolButton
						icon={UnderlineIcon}
						tooltip={t("project.editor.underline")}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton icon={Link01Icon} tooltip={t("project.editor.link")} />
					<ToolButton
						icon={Unlink01Icon}
						tooltip={t("project.editor.unlink")}
					/>
				</ToolsGroup>
			</div>
			<ScrollArea
				vertical
				className={cn(
					"min-h-0 flex-1",
					"w-full max-w-7xl",
					"px-12",
					"**:data-[slot=scroll-area-content]:flex",
					"**:data-[slot=scroll-area-content]:min-h-full",
					"**:data-[slot=scroll-area-content]:flex-col",
				)}
			>
				<div
					className={cn(
						"flex flex-1 flex-col",
						"shadow-md",
						"mb-6 p-12 pt-8",
						"border border-border",
					)}
				>
					{activeDocument && (
						<>
							<Breadcrumbs />
							<div
								className={cn(
									"flex-1",
									"border border-border",
									"bg-paper text-paper-foreground",
									"hyphens-auto font-editor text-lg leading-[1.7]",
									"[font-variant-numeric:oldstyle-nums]",
									"p-12",
									"whitespace-pre-wrap",
									"shadow-md",
								)}
							>
								{activeDocument?.body}
							</div>
						</>
					)}
					{!activeDocument && (
						<p className="text-center text-2xl text-muted/50">
							{t("project.editor.noDocument")}
						</p>
					)}
				</div>
			</ScrollArea>
		</div>
	);
}

function ToolsGroup({ children }: { children?: React.ReactNode }) {
	return <div className="flex items-center gap-x-0.5">{children}</div>;
}

function ToolButton({
	icon,
	onClick,
	isDisabled,
	tooltip,
}: {
	icon: ComponentProps<typeof HugeiconsIcon>["icon"];
	onClick?: () => void;
	isDisabled?: boolean;
	tooltip?: string;
}) {
	return (
		<Tooltip content={tooltip}>
			<Button square variant="outlined" onClick={onClick} disabled={isDisabled}>
				<HugeiconsIcon icon={icon} />
			</Button>
		</Tooltip>
	);
}

export { Editor };
