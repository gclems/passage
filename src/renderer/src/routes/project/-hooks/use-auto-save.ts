import { useEffect, useEffectEvent } from "react";

import { startAutoSave } from "@/routes/project/-hooks/auto-save";
import { useSaveDocuments } from "@/routes/project/-hooks/use-save-documents";

/** Enregistre les documents au fil de la saisie. */
export function useAutoSave(): void {
	const save = useEffectEvent(useSaveDocuments({ auto: true }));

	useEffect(() => startAutoSave(() => save()), []);
}
