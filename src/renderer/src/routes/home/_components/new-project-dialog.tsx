import { useEffect, useMemo, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { type SubmitHandler, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Button, Dialog } from "shanty-ui";
import * as z from "zod";

import { HookDirectoryInput } from "@/components/hook-form/hook-directory-input";
import { HookField } from "@/components/hook-form/hook-field";
import { HookForm } from "@/components/hook-form/hook-form";
import { HookInput } from "@/components/hook-form/hook-input";

type NewProjectForm = {
	title: string;
	path: string;
};

function NewProjectDialog({
	open,
	onCreated,
	...props
}: React.ComponentProps<typeof Dialog> & {
	onCreated: (projectPath: string) => void;
}) {
	const { t } = useTranslation();
	const [targetPath, setTargetPath] = useState<string | null>(null);

	// Les vérifications disque se font dans le main process : le schéma les
	// appelle en async une fois les champs remplis.
	const schema = useMemo(
		() =>
			z
				.object({
					title: z.string().min(1, t("newProject.fields.title.required")),
					path: z.string().min(1, t("newProject.fields.path.required")),
				})
				.superRefine(async (values, ctx) => {
					const check = await window.api.checkNewProject(values);
					setTargetPath(check.targetPath);
					for (const error of check.errors) {
						ctx.addIssue({
							code: "custom",
							path: [error.field],
							message: t(`newProject.errors.${error.code}`, error.params),
						});
					}
				}),
		[t],
	);

	const hookForm = useForm<NewProjectForm>({
		resolver: zodResolver(schema),
		mode: "onChange",
		defaultValues: { title: "", path: "" },
	});

	const onSubmit: SubmitHandler<NewProjectForm> = async (values) => {
		const result = await window.api.createProject(values);
		if (!result.ok) {
			for (const error of result.errors) {
				hookForm.setError(error.field, {
					message: t(`newProject.errors.${error.code}`, error.params),
				});
			}
			return;
		}
		onCreated(result.projectPath);
	};

	useEffect(() => {
		if (open) {
			hookForm.reset();
			setTargetPath(null);
		}
	}, [open, hookForm.reset]);

	return (
		<Dialog open={open} {...props}>
			<Dialog.Popup size="lg">
				<Dialog.Header title={t("newProject.title")} />
				<Dialog.Body>
					<HookForm
						id="new-project-form"
						hookForm={hookForm}
						onSubmit={hookForm.handleSubmit(onSubmit)}
						className="space-y-4"
					>
						<HookField name="title" required>
							<HookField.Label>
								{t("newProject.fields.title.label")}
							</HookField.Label>
							<HookField.Description>
								{t("newProject.fields.title.description")}
							</HookField.Description>
							<HookInput autoFocus autoComplete="off" />
							<HookField.ErrorMessage />
						</HookField>

						<HookField name="path" required>
							<HookField.Label>
								{t("newProject.fields.path.label")}
							</HookField.Label>
							<HookField.Description>
								{t("newProject.fields.path.description")}
							</HookField.Description>
							{/* Le chemin final dépend aussi du titre : on revalide le titre pour afficher son erreur. */}
							<HookDirectoryInput deps={["title"]} />
							<HookField.ErrorMessage />
							{targetPath && (
								<HookField.Description className="truncate">
									{t("newProject.fields.path.target", { path: targetPath })}
								</HookField.Description>
							)}
						</HookField>
					</HookForm>
				</Dialog.Body>
				<Dialog.Footer>
					<Dialog.CloseButton>{t("common.cancel")}</Dialog.CloseButton>
					<Button
						type="submit"
						form="new-project-form"
						color="primary"
						size="lg"
						className="disabled:opacity-50"
						disabled={
							!hookForm.formState.isValid || hookForm.formState.isSubmitting
						}
					>
						{t("newProject.submit")}
					</Button>
				</Dialog.Footer>
			</Dialog.Popup>
		</Dialog>
	);
}

export { NewProjectDialog };
