import { useContext } from "react";

import { useController } from "react-hook-form";

import { DirectoryInput } from "@/components/directory-input";
import { FieldContext } from "@/components/hook-form/hook-field";

function HookDirectoryInput({
	name,
	onChange,
	...props
}: React.ComponentProps<typeof DirectoryInput>) {
	const fieldContext = useContext(FieldContext);

	const { field } = useController({
		name: name ?? fieldContext?.name ?? "",
	});

	return (
		<DirectoryInput
			{...props}
			name={field.name}
			value={field.value ?? ""}
			onChange={(val) => {
				field.onChange(val ?? "");
				field.onBlur();
				onChange?.(val);
			}}
		/>
	);
}

export { HookDirectoryInput };
