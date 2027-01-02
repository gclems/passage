import { type ComponentProps, useEffect, useRef } from "react";

import {
	AlignVerticalCenterIcon,
	BookmarkAdd01Icon,
	CancelCircleHalfDotIcon,
	CenterFocusIcon,
	FloppyDiskIcon,
	LeftToRightBlockQuoteIcon,
	MenuSquareIcon,
	Search01Icon,
	SeparatorHorizontalIcon,
	TextBoldIcon,
	TextItalicIcon,
	WorkHistoryIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { EditorContent, useEditorState } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import { Button, cn, Menu, ScrollArea, Tooltip } from "shanty-ui";

import { useShortcut, useShortcutLabel } from "@/hooks/use-shortcut";
import { Breadcrumbs } from "@/routes/project/-components/editor/breadcrumbs";
import { FocusModeBar } from "@/routes/project/-components/editor/focus-mode-bar";
import { listCrumbs } from "@/routes/project/-components/editor/list-crumbs";
import { useActiveDocument } from "@/routes/project/-hooks/use-active-document";
import type { Book } from "@/routes/project/-hooks/use-books";
import { useCaretScroll } from "@/routes/project/-hooks/use-caret-scroll";
import { useDocumentEditor } from "@/routes/project/-hooks/use-document-editor";
import { FOCUS_MODE_SHORTCUT } from "@/routes/project/-hooks/use-focus-mode";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useSaveDocuments } from "@/routes/project/-hooks/use-save-documents";
import { useSearchInEditor } from "@/routes/project/-hooks/use-search-in-editor";
import { SEARCH_SHORTCUT } from "@/routes/project/-hooks/use-workspace-shortcuts";
import { useExportDialogStore } from "@/stores/export-dialog";
import { useFocusModeStore, useIsToolBarShown } from "@/stores/focus-mode";
import { useHasUnsaved } from "@/stores/open-documents";
import { usePreviewStore } from "@/stores/preview";
import { useSearchStore } from "@/stores/search";
import { useTextSettingsStore } from "@/stores/text-settings";
import { useTypewriterStore } from "@/stores/typewriter";
import { useVersionsDialogStore } from "@/stores/versions-dialog";

function Editor({
	projectTitle,
	books,
	noteCategories,
}: {
	projectTitle: string;
	books: Book[];
	noteCategories: NoteCategory[];
}) {
	const { t } = useTranslation();

	const activeDocument = useActiveDocument();
	const { editor, canReset, reset } = useDocumentEditor(activeDocument);
	useCaretScroll(editor, activeDocument?.path);
	useSearchInEditor(editor, activeDocument?.path);
	const isFocusMode = useFocusModeStore((state) => state.enabled);
	const isProjectBarShown = useFocusModeStore((state) => state.projectBarShown);
	const isToolBarShown = useIsToolBarShown();
	const isTypewriter = useTypewriterStore((state) => state.enabled);
	const focusModeShortcut = useShortcutLabel(FOCUS_MODE_SHORTCUT);
	const searchShortcut = useShortcutLabel(SEARCH_SHORTCUT);

	const language = useTextSettingsStore((state) => state.language);

	const save = useSaveDocuments();
	const hasUnsaved = useHasUnsaved();
	const openVersions = useVersionsDialogStore((state) => state.setView);

	const active = useEditorState({
		editor,
		selector: ({ editor }) => ({
			bold: editor.isActive("bold"),
			italic: editor.isActive("italic"),
			blockquote: editor.isActive("blockquote"),
		}),
	});

	useShortcut({ code: "KeyS", mod: true }, save);

	// Le bouton qui avait le focus est masqué, à l'entrée comme à la sortie.
	const wasFocusMode = useRef(isFocusMode);
	useEffect(() => {
		if (wasFocusMode.current === isFocusMode) return;
		wasFocusMode.current = isFocusMode;
		if (editor.isDestroyed || useSearchStore.getState().opened) return;
		editor.view.focus();
	}, [editor, isFocusMode]);

	// Une barre masquée avec le focus le perdrait : l'auteur reprend son texte.
	// biome-ignore lint/correctness/useExhaustiveDependencies: à chaque barre masquée
	useEffect(() => {
		const sidebar = document.activeElement?.closest("[data-sidebar]");
		if (!sidebar || sidebar.checkVisibility() || editor.isDestroyed) return;
		editor.view.focus();
	}, [editor, isProjectBarShown, isToolBarShown]);

	return (
		<div
			className={cn(
				!isFocusMode && "gap-y-6 pt-6",
				"h-screen w-full overflow-hidden",
				"flex flex-col",
				"items-center",
				"min-w-200",
			)}
		>
			{isFocusMode && <FocusModeBar />}
			<div
				className={cn(
					"w-full shrink-0 px-12",
					// Aligné sur le cadre de la page, plus bas.
					"max-w-[845px]",
					isFocusMode ? "hidden" : "flex items-center justify-between gap-x-2",
				)}
			>
				<ToolsGroup>
					<Menu>
						<Menu.Trigger
							aria-label={t("project.editor.menu")}
							render={<Button variant="outlined" />}
						>
							<HugeiconsIcon icon={MenuSquareIcon} />
						</Menu.Trigger>
						<Menu.Popup>
							<Menu.Item onClick={() => openVersions("create")}>
								{t("project.versions.createAction")}
							</Menu.Item>
							<Menu.Item onClick={() => openVersions("history")}>
								{t("project.versions.historyAction")}
							</Menu.Item>
							<Menu.Item onClick={() => usePreviewStore.getState().open()}>
								{t("project.preview.action")}
							</Menu.Item>
							<Menu.Item onClick={() => useExportDialogStore.getState().open()}>
								{t("project.export.action")}
							</Menu.Item>
							<Menu.Item render={<Link to="/home" />}>
								{t("project.closeProject")}
							</Menu.Item>
						</Menu.Popup>
					</Menu>
				</ToolsGroup>
				<ToolsGroup>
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
						icon={BookmarkAdd01Icon}
						tooltip={t("project.versions.createAction")}
						onClick={() => openVersions("create")}
					/>
					<ToolButton
						icon={WorkHistoryIcon}
						tooltip={t("project.versions.historyAction")}
						onClick={() => openVersions("history")}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton
						icon={TextBoldIcon}
						tooltip={t("project.editor.bold")}
						onClick={() => editor.chain().focus().toggleBold().run()}
						isDisabled={!activeDocument}
						isActive={active.bold}
					/>
					<ToolButton
						icon={TextItalicIcon}
						tooltip={t("project.editor.italic")}
						onClick={() => editor.chain().focus().toggleItalic().run()}
						isDisabled={!activeDocument}
						isActive={active.italic}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton
						icon={LeftToRightBlockQuoteIcon}
						tooltip={t("project.editor.blockquote")}
						onClick={() => editor.chain().focus().toggleBlockquote().run()}
						isDisabled={!activeDocument}
						isActive={active.blockquote}
					/>
					<ToolButton
						icon={SeparatorHorizontalIcon}
						tooltip={t("project.editor.sceneBreak")}
						onClick={() => editor.chain().focus().setHorizontalRule().run()}
						isDisabled={!activeDocument}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton
						icon={Search01Icon}
						tooltip={t("project.search.action", { shortcut: searchShortcut })}
						onClick={() => useSearchStore.getState().open("project")}
					/>
				</ToolsGroup>
				<ToolsGroup>
					<ToolButton
						icon={AlignVerticalCenterIcon}
						tooltip={t("project.editor.typewriter")}
						onClick={() => {
							window.api.setTypewriter(!isTypewriter);
							if (activeDocument) editor.view.focus();
						}}
						isActive={isTypewriter}
					/>
					<ToolButton
						icon={CenterFocusIcon}
						tooltip={t("project.editor.focusMode", {
							shortcut: focusModeShortcut,
						})}
						onClick={() => useFocusModeStore.getState().setEnabled(true)}
						isDisabled={!activeDocument}
						isActive={isFocusMode}
					/>
				</ToolsGroup>
			</div>
			<ScrollArea
				vertical
				className={cn(
					"min-h-0 flex-1",
					// Toute la largeur : la molette marche aussi à côté de la page.
					"w-full px-12",
					"**:data-[slot=scroll-area-content]:flex",
					"**:data-[slot=scroll-area-content]:min-h-full",
					"**:data-[slot=scroll-area-content]:flex-col",
				)}
			>
				<div
					className={cn(
						"flex flex-1 flex-col",
						// 600 px de texte, soit environ 80 caractères par ligne.
						"mx-auto w-full max-w-[760px]",
						"mt-[var(--typewriter-space,0px)] mb-6 p-12 pt-8",
						"border",
						isFocusMode ? "border-transparent" : "border-border shadow-md",
					)}
				>
					{activeDocument && (
						<>
							{/* Garde sa place : le texte ne bouge pas dans la page. */}
							<div className={cn(isFocusMode && "invisible")}>
								<Breadcrumbs
									crumbs={listCrumbs(activeDocument, {
										title: projectTitle,
										books,
										noteCategories,
									})}
								/>
							</div>
							<EditorContent
								editor={editor}
								// Hérité par le texte : césure, lecteurs d'écran.
								lang={language ?? undefined}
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
	/** Pour une bascule seulement. */
	isActive?: boolean;
	/** Sert aussi d'étiquette accessible. */
	tooltip: string;
}) {
	return (
		<Tooltip
			content={tooltip}
			render={
				<Button
					square
					aria-label={tooltip}
					aria-pressed={isActive}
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
