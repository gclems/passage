import { ChevronLeftIcon, ChevronRightIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { motion } from "motion/react";
import { cn, ScrollArea } from "shanty-ui";

const TRANSITION = { duration: 0.1, ease: "easeInOut" } as const;
const WIDTH_OPENED = "10%";
const MIN_WIDTH_OPENED = "300px";
const WIDTH_CLOSED = "0%";
const MIN_WIDTH_CLOSED = "16px";

function Sidebar({
	side,
	opened,
	toggle,
	hidden,
	children,
}: {
	side: "left" | "right";
	opened: boolean;
	toggle: () => void;
	/** Retirée de l'écran et du parcours au clavier, sans perdre son état. */
	hidden: boolean;
	children: React.ReactNode;
}) {
	return (
		<motion.div
			className={cn(
				"relative h-screen shrink-0 bg-surface shadow-xs",
				hidden && "hidden",
			)}
			initial={false}
			animate={{
				width: opened ? WIDTH_OPENED : WIDTH_CLOSED,
				minWidth: opened ? MIN_WIDTH_OPENED : MIN_WIDTH_CLOSED,
			}}
			transition={TRANSITION}
		>
			{/* contain : le compteur change à chaque frappe, sans refaire la mise en
			    page de l'éditeur, lente pour un long document. */}
			<motion.div
				className="h-screen w-full overflow-hidden contain-strict"
				initial={false}
				animate={{ opacity: opened ? 1 : 0 }}
				transition={TRANSITION}
			>
				<ScrollArea vertical className="h-full">
					<div className="px-8 py-4">{children}</div>
				</ScrollArea>
			</motion.div>

			<button
				type="button"
				className={cn(
					"absolute top-8 flex size-12 appearance-none items-center justify-center rounded-full bg-surface shadow-xs",
					{
						"-right-6": side === "left",
						"-left-6": side === "right",
					},
				)}
				onClick={toggle}
			>
				<motion.span
					className="flex"
					initial={false}
					animate={{ rotate: opened ? 0 : 180 }}
					transition={TRANSITION}
				>
					<HugeiconsIcon
						icon={side === "left" ? ChevronLeftIcon : ChevronRightIcon}
					/>
				</motion.span>
			</button>
		</motion.div>
	);
}

export { Sidebar };
