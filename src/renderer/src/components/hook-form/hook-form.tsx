import type { ComponentProps } from "react";

import { type FieldValues, FormProvider, type useForm } from "react-hook-form";

function HookForm<T extends FieldValues>({
	hookForm,
	...props
}: ComponentProps<"form"> & {
	hookForm: ReturnType<typeof useForm<T>>;
}) {
	return (
		<FormProvider {...hookForm}>
			<form {...props} />
		</FormProvider>
	);
}

export { HookForm };
