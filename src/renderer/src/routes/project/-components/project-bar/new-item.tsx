import { useEffect, useRef, useState } from "react";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "shanty-ui";

import { TitleInput } from "@/routes/project/-components/project-bar/title-input";

/** Bouton d'ajout, remplacé par un champ : le nom du fichier vient du titre. */
function NewItem({
	label,
	fieldLabel,
	onCreate,
}: {
	label: string;
	fieldLabel: string;
	onCreate: (title: string) => void;
}) {
	const [isOpened, setIsOpened] = useState(false);
	const [refocus, setRefocus] = useState(false);
	const button = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!refocus) return;
		button.current?.focus();
		setRefocus(false);
	}, [refocus]);

	if (isOpened) {
		return (
			<div className="flex min-h-[28px] min-w-0 flex-1 items-center px-1">
				<TitleInput
					title=""
					label={fieldLabel}
					onEnd={(title, fromKeyboard) => {
						setIsOpened(false);
						if (title !== null) onCreate(title);
						else setRefocus(fromKeyboard);
					}}
				/>
			</div>
		);
	}
	return (
		<Button
			ref={button}
			size="sm"
			variant="ghost"
			className="gap-x-1.5"
			onClick={() => setIsOpened(true)}
		>
			<HugeiconsIcon icon={Add01Icon} size={16} />
			{label}
		</Button>
	);
}

export { NewItem };
