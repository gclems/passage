import type { ComponentProps } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "shanty-ui";
import { mergeProps, useRender } from "shanty-ui/base";

interface Props extends useRender.ComponentProps<"button"> {}

function Root({ className, render, ...props }: Props) {
	const element = useRender({
		defaultTagName: "button",
		render,
		props: mergeProps<"button">(
			{
				className: cn(
					"relative",
					"flex w-fit flex-col rounded-md border border-border p-4 text-left font-semibold hover:border-foreground",
					"has-[svg]:pl-12",
					className,
				),
			} as React.ComponentPropsWithRef<"button">,
			props,
		),
	});

	return element;
}

const Icon = (props: ComponentProps<typeof HugeiconsIcon>) => {
	return (
		<div className="absolute top-1/2 left-4 -translate-y-1/2">
			<HugeiconsIcon className="size-6" {...props} />
		</div>
	);
};

const Title = ({ children }: { children: React.ReactNode }) => {
	return <div className="font-semibold">{children}</div>;
};

const Subtitle = ({
	children,
	trancateStart,
}: {
	children: React.ReactNode;
	trancateStart?: boolean;
}) => {
	return (
		<div
			className={cn("text-muted text-sm", { "truncate-start": trancateStart })}
		>
			<bdi>{children}</bdi>
		</div>
	);
};

const Shortcut = ({ children }: { children: React.ReactNode }) => {
	return (
		<div className="absolute right-2 bottom-0.5 text-muted text-xs leading-none opacity-60">
			{children}
		</div>
	);
};

const HomeButton = Object.assign(Root, {
	Root,
	Icon,
	Title,
	Subtitle,
	Shortcut,
});

export { HomeButton };
