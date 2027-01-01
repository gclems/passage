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
import { EditorContent, useEditorState } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import { Button, cn, Menu, ScrollArea, Tooltip } from "shanty-ui";

import { useShortcut } from "@/hooks/use-shortcut";
import { Breadcrumbs } from "@/routes/project/-components/editor/breadcrumbs";
import { useActiveDocument } from "@/routes/project/-hooks/use-active-document";
import { useDocumentEditor } from "@/routes/project/-hooks/use-document-editor";
import { useSaveDocuments } from "@/routes/project/-hooks/use-save-documents";
import { useHasUnsaved } from "@/stores/open-documents";

function Editor() {
	const { t } = useTranslation();

	const activeDocument = useActiveDocument();
	const { editor, canReset, reset } = useDocumentEditor(activeDocument);

	const save = useSaveDocuments();
	const hasUnsaved = useHasUnsaved();

	const marks = useEditorState({
		editor,
		selector: ({ editor }) => ({
			bold: editor.isActive("bold"),
			italic: editor.isActive("italic"),
		}),
	});

	useShortcut({ code: "KeyS", mod: true }, save);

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
						onClick={save}
						isDisabled={!hasUnsaved}
					/>
					<ToolButton
						icon={CancelCircleHalfDotIcon}
						tooltip={t("project.editor.reset")}
						onClick={reset}
						isDisabled={!canReset}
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
					<ToolButton
						icon={TextBoldIcon}
						tooltip={t("project.editor.bold")}
						onClick={() => editor.chain().focus().toggleBold().run()}
						isActive={marks.bold}
					/>
					<ToolButton
						icon={TextItalicIcon}
						tooltip={t("project.editor.italic")}
						onClick={() => editor.chain().focus().toggleItalic().run()}
						isActive={marks.italic}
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
							<EditorContent
								editor={editor}
								className={cn(
									"flex flex-1 flex-col",
									"border border-border",
									"bg-paper text-paper-foreground",
									"p-12",
									"shadow-md",
								)}
							/>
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
	isActive,
	tooltip,
}: {
	icon: ComponentProps<typeof HugeiconsIcon>["icon"];
	onClick?: () => void;
	isDisabled?: boolean;
	isActive?: boolean;
	tooltip?: string;
}) {
	return (
		<Tooltip
			content={tooltip}
			render={
				<Button
					square
					variant={isActive ? "contained" : "outlined"}
					onClick={onClick}
					disabled={isDisabled}
				/>
			}
		>
			<HugeiconsIcon icon={icon} />
		</Tooltip>
	);
}

export { Editor };
