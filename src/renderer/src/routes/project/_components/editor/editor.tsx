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

function Editor() {
	const { t } = useTranslation();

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
					"max-w-7xl",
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
						"mb-6 p-12",
						"border border-border",
					)}
				>
					<div
						className={cn(
							"flex-1",
							"border border-border",
							"bg-paper text-paper-foreground",
							"hyphens-auto font-editor text-lg leading-[1.7]",
							"[font-variant-numeric:oldstyle-nums]",
							"p-12",
							"shadow-md",
						)}
					>
						<p>
							Lorem ipsum dolor sit amet, consectetur adipiscing elit. Etiam
							auctor velit feugiat risus feugiat viverra. Nullam ultrices eu
							ipsum in consequat. Sed eget libero quis quam dignissim imperdiet
							eu eu velit. Vestibulum eu placerat erat. Nulla facilisi. Quisque
							efficitur at lectus eget ultricies. Mauris nibh arcu, eleifend
							convallis nisl quis, vestibulum rhoncus diam. Integer et augue ut
							mauris sollicitudin varius. Vestibulum a arcu ante. Mauris quis
							augue euismod, bibendum justo in, ullamcorper ipsum. Praesent
							varius porttitor dapibus. Nulla hendrerit elementum convallis.
							Nunc tristique aliquet mauris et pretium. Aenean interdum auctor
							arcu. Mauris vel mollis risus, id mattis orci. Proin tincidunt
							metus ac nibh rutrum, et interdum enim consectetur. Morbi euismod
							elit eu nunc blandit sodales. Proin eu tortor libero. Nunc gravida
							magna id lacus consequat luctus. Nullam viverra aliquet urna, a
							sodales dui lacinia vel. Vestibulum ante ipsum primis in faucibus
							orci luctus et ultrices posuere cubilia curae; Cras eu nulla
							lacus. Proin dui mauris, pharetra vel scelerisque id, posuere at
							magna. Sed nec libero sit amet erat faucibus dignissim eu ac
							massa. Maecenas id aliquam felis. Pellentesque sed ultrices mi.
							Fusce egestas lectus sed risus molestie tristique. Suspendisse et
							aliquam erat, non venenatis magna. Nullam id maximus turpis.
							Curabitur consectetur eros quis nisi pellentesque, at tristique
							lacus suscipit. Curabitur ac enim nec metus rhoncus sollicitudin
							vitae eget metus. Integer molestie molestie nulla. Mauris eu est
							blandit, pellentesque lorem eu, cursus odio. Donec elit risus,
							faucibus quis eros ut, molestie accumsan justo. Mauris id dolor ut
							felis ultricies ultrices. In sodales ultricies dolor, in gravida
							sem elementum vel. Pellentesque ornare gravida quam. Vestibulum
							malesuada nibh eget eros convallis elementum. Phasellus venenatis
							purus et justo semper, a tempor dui molestie. Donec laoreet
							dignissim massa, ultricies vulputate dui tempor fermentum.
							Phasellus cursus mi elit, convallis euismod purus vestibulum nec.
							Donec non commodo orci. Nullam auctor pretium nunc eu dapibus.
							Cras auctor pulvinar elit, in facilisis arcu ultricies ut. Donec
							luctus porttitor nulla a porta. Cras non urna id turpis porta
							condimentum. Sed odio tellus, consequat eu lacinia in, maximus
							placerat erat. Nullam sit amet neque a tellus lacinia eleifend sed
							et urna. Morbi ac dolor at dolor gravida faucibus. In congue
							molestie metus, et sodales elit. Nullam accumsan rutrum velit at
							volutpat. Curabitur tincidunt ut sapien et convallis. Curabitur
							bibendum arcu ac tellus fringilla lobortis. Vivamus suscipit
							bibendum commodo.
						</p>
					</div>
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
