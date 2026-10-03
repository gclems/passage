import { useEffect, useMemo, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { type SubmitHandler, useForm } from "react-hook-form";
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
	const [targetPath, setTargetPath] = useState<string | null>(null);

	// Les vérifications disque se font dans le main process : le schéma les
	// appelle en async une fois les champs remplis.
	const schema = useMemo(
		() =>
			z
				.object({
					title: z
						.string()
						.min(1, "Veuillez saisir un titre pour votre projet"),
					path: z.string().min(1, "Veuillez saisir l'emplacement du projet"),
				})
				.superRefine(async (values, ctx) => {
					const check = await window.api.checkNewProject(values);
					setTargetPath(check.targetPath);
					for (const error of check.errors) {
						ctx.addIssue({
							code: "custom",
							path: [error.field],
							message: error.message,
						});
					}
				}),
		[],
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
				hookForm.setError(error.field, { message: error.message });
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
				<Dialog.Header title="Nouveau projet" />
				<Dialog.Body>
					<HookForm
						id="new-project-form"
						hookForm={hookForm}
						onSubmit={hookForm.handleSubmit(onSubmit)}
						className="space-y-4"
					>
						<HookField name="title" required>
							<HookField.Label>Titre</HookField.Label>
							<HookField.Description>
								Le titre est provisoire, il pourra être modifié plus tard.
							</HookField.Description>
							<HookInput autoFocus autoComplete="off" />
							<HookField.ErrorMessage />
						</HookField>

						<HookField name="path" required>
							<HookField.Label>Chemin du projet</HookField.Label>
							<HookField.Description>
								Sélectionner l'endroit où le répertoire du projet sera créé.
							</HookField.Description>
							{/* Le chemin final dépend aussi du titre : on revalide le titre pour afficher son erreur. */}
							<HookDirectoryInput deps={["title"]} />
							<HookField.ErrorMessage />
							{targetPath && (
								<HookField.Description className="truncate">
									Le projet sera créé dans : {targetPath}
								</HookField.Description>
							)}
						</HookField>
					</HookForm>
				</Dialog.Body>
				<Dialog.Footer>
					<Dialog.CloseButton>Annuler</Dialog.CloseButton>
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
						Créer le projet
					</Button>
				</Dialog.Footer>
			</Dialog.Popup>
		</Dialog>
	);
}

export { NewProjectDialog };
