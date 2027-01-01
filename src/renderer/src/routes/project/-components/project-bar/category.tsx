import { useState } from "react";

import { ChevronRightIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";

const TRANSITION = { duration: 0.1, ease: "easeInOut" } as const;

function Category({
	title,
	children,
}: {
	title: string;
	children?: React.ReactNode;
}) {
	const [expanded, setExpanded] = useState(false);

	return (
		<div>
			<button
				type="button"
				className="appearance-none"
				aria-expanded={expanded}
				onClick={() => setExpanded(!expanded)}
			>
				<h2 className="flex">
					<motion.span
						className="flex"
						initial={false}
						animate={{ rotate: expanded ? 90 : 0 }}
						transition={TRANSITION}
					>
						<HugeiconsIcon icon={ChevronRightIcon} />
					</motion.span>
					{title}
				</h2>
			</button>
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
