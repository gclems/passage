import { ChevronLeftIcon, ChevronRightIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { motion } from "motion/react";
import { cn, ScrollArea } from "shanty-ui";

const TRANSITION = { duration: 0.1, ease: "easeInOut" } as const;
const WIDTH_OPENED = "10%";
const MIN_WIDTH_OPENED = "300px";
const WIDTH_CLOSED = "0%";
const MIN_WIDTH_CLOSED = "16px";

/**
 * docked : à côté de la page. overlay : par-dessus ses marges, toujours dépliée,
 * sans que le texte ne bouge. hidden : retirée de l'écran et du parcours au
 * clavier, sans perdre son état.
 */
type SidebarDisplay = "docked" | "overlay" | "hidden";

function Sidebar({
	side,
	opened,
	toggle,
	display,
	scrollable = true,
	children,
}: {
	side: "left" | "right";
	opened: boolean;
	toggle: () => void;
	display: SidebarDisplay;
	/** false : le contenu occupe toute la barre et gère son défilement. */
	scrollable?: boolean;
	children: React.ReactNode;
}) {
	return (
		<motion.div
			data-sidebar
			className={cn(
				"h-screen shrink-0 bg-surface shadow-xs",
				display === "docked" && "relative",
				display === "hidden" && "hidden",
				// « ! » l'emporte sur l'animation, qui suit toujours opened : en
				// redevenant docked, la barre est aussitôt comme avant.
				display === "overlay" && [
					"fixed top-0 z-10 w-(--sidebar-overlay-width)!",
					side === "left" ? "left-0" : "right-0",
				],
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
				className={cn(
					"h-screen w-full overflow-hidden contain-strict",
					display === "overlay" && "opacity-100!",
				)}
				initial={false}
				animate={{ opacity: opened ? 1 : 0 }}
				transition={TRANSITION}
			>
				{scrollable ? (
					<ScrollArea vertical className="h-full">
						<div className="px-8 py-4">{children}</div>
					</ScrollArea>
				) : (
					children
				)}
			</motion.div>

			{/* Ailleurs, les boutons du mode concentration la montrent et la masquent. */}
			{display === "docked" && (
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
			)}
		</motion.div>
	);
}

export type { SidebarDisplay };
export { Sidebar };
