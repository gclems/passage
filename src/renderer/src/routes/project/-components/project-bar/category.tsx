import { useState } from "react";

import { ChevronRightIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";

import type { TitleButtonProps } from "@/routes/project/-components/project-bar/editable-title";

const TRANSITION = { duration: 0.1, ease: "easeInOut" } as const;

/**
 * Section repliable. Son état peut être géré par l'appelant (expanded et
 * onExpandedChange), et son titre entouré d'autres éléments (renderHeader).
 */
function Category({
	title,
	children,
	expanded: controlled,
	onExpandedChange,
	renderHeader = (renderButton) => renderButton({}),
}: {
	title: string;
	children?: React.ReactNode;
	expanded?: boolean;
	onExpandedChange?: (expanded: boolean) => void;
	renderHeader?: (
		renderButton: (props: Partial<TitleButtonProps>) => React.ReactNode,
	) => React.ReactNode;
}) {
	const [uncontrolled, setUncontrolled] = useState(false);
	const expanded = controlled ?? uncontrolled;

	return (
		<div>
			{renderHeader((props) => (
				<button
					type="button"
					className="min-w-0 appearance-none"
					aria-expanded={expanded}
					onClick={() => {
						setUncontrolled(!expanded);
						onExpandedChange?.(!expanded);
					}}
					{...props}
				>
					<h2 className="flex">
						<motion.span
							className="flex shrink-0"
							initial={false}
							animate={{ rotate: expanded ? 90 : 0 }}
							transition={TRANSITION}
						>
							<HugeiconsIcon icon={ChevronRightIcon} className="size-6" />
						</motion.span>
						<span className="truncate">{title}</span>
					</h2>
				</button>
			))}
			<AnimatePresence>
				{expanded && (
					<motion.div
						initial={{ opacity: 0, height: 0 }}
						animate={{ opacity: 1, height: "auto" }}
						exit={{ opacity: 0, height: 0 }}
						transition={TRANSITION}
						className="overflow-hidden"
					>
						<div className="min-h-20 border border-border">{children}</div>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

export { Category };
