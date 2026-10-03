import { useState } from "react";

import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

function DirectoryInput({
	name,
	value,
	onChange,
	...props
}: Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> & {
	value?: string | null;
	onChange?: (path: string | null) => void;
}) {
	const { t } = useTranslation();
	const [internalPath, setInternalPath] = useState<string | null>(null);
	const path = value !== undefined ? value : internalPath;

	async function pickDirectory(): Promise<void> {
		const selected = await window.api.pickDirectory();
		onChange?.(selected);
		setInternalPath(selected);
	}

	return (
		<div className="flex items-baseline gap-x-2">
			<Button
				size="sm"
				variant="outlined"
				type="button"
				onClick={pickDirectory}
			>
				{t("directoryInput.choose")}
			</Button>
			<div className="flex-1 truncate text-muted text-sm">{path}</div>
			<input type="hidden" name={name} value={path ?? ""} {...props} />
		</div>
	);
}

export { DirectoryInput };
