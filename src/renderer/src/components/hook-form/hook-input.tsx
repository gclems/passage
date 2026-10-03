import { useContext } from "react";

import { useFormContext } from "react-hook-form";
import { Input } from "shanty-ui";

import { FieldContext } from "@/components/hook-form/hook-field";

function HookInput({ name, ...props }: React.ComponentProps<typeof Input>) {
	const hookForm = useFormContext();
	const fieldContext = useContext(FieldContext);

	return (
		<Input
			{...hookForm.register(name ?? fieldContext?.name ?? "")}
			{...props}
		/>
	);
}

export { HookInput };
