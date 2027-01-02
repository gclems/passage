import { useEffect, useState } from "react";

import { Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "react-i18next";

import { createHold } from "@/hooks/hold-value";
import { useFocusModeStore } from "@/stores/focus-mode";

type UpdateProgress = NonNullable<
	Awaited<ReturnType<typeof window.api.updater.getProgress>>
>;

// Une recherche peut durer une fraction de seconde : le temps de la lire.
const MIN_DISPLAY_MS = 1000;

function useUpdateProgress(): UpdateProgress | null {
	const [progress, setProgress] = useState<UpdateProgress | null>(null);

	useEffect(() => {
		const hold = createHold(setProgress, MIN_DISPLAY_MS);
		// On s'abonne avant de lire l'étape en cours, pour n'en rater aucune. Une
		// étape reçue entre-temps l'emporte : la lecture peut être périmée.
		let isReceived = false;
		const unsubscribe = window.api.updater.onProgress((next) => {
			isReceived = true;
			hold.set(next);
		});
		window.api.updater.getProgress().then((current) => {
			if (!isReceived) hold.set(current);
		});
		return () => {
			isReceived = true;
			unsubscribe();
			hold.cancel();
		};
	}, []);

	return progress;
}

/** Signale discrètement la recherche ou le téléchargement d'une mise à jour. */
function UpdateIndicator() {
	const { t } = useTranslation();
	const progress = useUpdateProgress();
	const isFocusMode = useFocusModeStore((state) => state.enabled);

	if (isFocusMode) return null;

	// Dans la marge du haut, seul endroit libre sur tous les écrans. L'élément
	// reste vide le reste du temps : un lecteur d'écran n'annonce que ce qui
	// change dans une zone déjà présente.
	return (
		<div
			role="status"
			className="pointer-events-none fixed inset-x-0 top-0.5 flex justify-center text-xs"
		>
			{progress && (
				<p className="flex items-center gap-x-1.5 rounded-full bg-background px-2 text-foreground/80 leading-4 starting:opacity-0 transition-opacity duration-300">
					<span
						aria-hidden
						className="flex animate-spin motion-reduce:animate-none"
					>
						<HugeiconsIcon icon={Loading03Icon} size={12} />
					</span>
					{progress.status === "checking"
						? t("update.checkingProgress")
						: t("update.downloadingProgress", { version: progress.version })}
				</p>
			)}
		</div>
	);
}

export { UpdateIndicator };
