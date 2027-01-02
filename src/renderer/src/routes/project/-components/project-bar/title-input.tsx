import { useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { cn } from "shanty-ui";

import { cleanTitle } from "@/routes/project/-hooks/document-files";

/**
 * Champ de renommage en place. Entrée ou un clic ailleurs valide, Échap annule.
 * onEnd reçoit null si le titre ne change pas, et fromKeyboard.
 */
function TitleInput({
	title,
	label,
	onEnd,
}: {
	title: string;
	/** Nom du champ, « Titre du document » par défaut. */
	label?: string;
	onEnd: (title: string | null, fromKeyboard: boolean) => void;
}) {
	const { t } = useTranslation();
	const [isEmpty, setIsEmpty] = useState(false);
	// Retirer le champ de la page lui fait aussi perdre le focus.
	const ended = useRef(false);

	function end(value: string | null, fromKeyboard: boolean): void {
		if (ended.current) return;
		ended.current = true;
		const clean = value === null ? "" : cleanTitle(value);
		onEnd(clean === "" || clean === title ? null : clean, fromKeyboard);
	}

	return (
		<input
			ref={focusAndSelect}
			type="text"
			defaultValue={title}
			aria-label={label ?? t("project.structure.titleField")}
			aria-invalid={isEmpty}
			placeholder={t("project.structure.titleRequired")}
			className={cn(
				"min-w-0 flex-1 select-text rounded-sm bg-paper px-1 font-normal text-paper-foreground outline-2",
				isEmpty ? "outline-destructive" : "outline-accent-foreground",
			)}
			onChange={({ target }) => setIsEmpty(cleanTitle(target.value) === "")}
			onBlur={({ target }) => end(target.value, false)}
			onKeyDown={(event) => {
				// Entrée valide d'abord la saisie d'un clavier à composition.
				if (event.nativeEvent.isComposing) return;
				if (event.key === "Escape") {
					// Sinon la touche fermerait aussi la liste des tomes.
					event.stopPropagation();
					end(null, true);
				}
				if (event.key !== "Enter") return;
				// Sinon la touche cliquerait le bouton qui remplace le champ.
				event.preventDefault();
				if (cleanTitle(event.currentTarget.value) === "") setIsEmpty(true);
				else end(event.currentTarget.value, true);
			}}
		/>
	);
}

function focusAndSelect(input: HTMLInputElement | null): void {
	input?.focus();
	input?.select();
}

export { TitleInput };
