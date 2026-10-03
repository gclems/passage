import { createContext, useContext } from "react";

import { get, useFormContext, useFormState } from "react-hook-form";
import { Label as BaseLabel, cn } from "shanty-ui";

interface FieldContextValue {
	name: string;
	required: boolean;
}

const FieldContext = createContext<FieldContextValue | undefined>(undefined);

function Root({
	children,
	className,
	name,
	required = false,
}: {
	name: string;
	required?: boolean;
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<FieldContext.Provider value={{ name, required }}>
			<div className={cn("space-y-1", className)}>{children}</div>
		</FieldContext.Provider>
	);
}

const Label = ({
	children,
	...props
}: React.ComponentProps<typeof BaseLabel>) => {
	const context = useContext(FieldContext);
	if (!context) {
		throw new Error("HookField.Label must be used within a HookField");
	}

	return (
		<BaseLabel htmlFor={context.name} {...props}>
			{children}
			{context.required && "*"}
		</BaseLabel>
	);
};

const Description = ({ className, ...props }: React.ComponentProps<"div">) => {
	return <div className={cn("text-muted text-xs", className)} {...props} />;
};

const ErrorMessage = ({ className, ...props }: React.ComponentProps<"div">) => {
	const context = useContext(FieldContext);
	if (!context) {
		throw new Error("HookField.ErrorMessage must be used within a HookField");
	}

	const hookContext = useFormContext();
	if (!hookContext) {
		throw new Error(
			"HookField.ErrorMessage must be used within a FormProvider",
		);
	}

	const { errors } = useFormState({
		control: hookContext.control,
		name: context.name,
	});
	const error = get(errors, context.name);
	if (!error) return null;

	return (
		<div className={cn("text-destructive text-xs", className)} {...props}>
			{error.message}
		</div>
	);
};

const HookField = Object.assign(Root, {
	Root,
	Label,
	Description,
	ErrorMessage,
});

export { ErrorMessage, FieldContext, HookField };
