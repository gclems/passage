import { useEffect } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { type SubmitHandler, useForm } from "react-hook-form";
import { Button, Dialog } from "shanty-ui";
import * as z from "zod";

import { HookDirectoryInput } from "@/components/hook-form/hook-directory-input";
import { HookField } from "@/components/hook-form/hook-field";
import { HookForm } from "@/components/hook-form/hook-form";
import { HookInput } from "@/components/hook-form/hook-input";

const schema = z.object({
	title: z.string().min(1, "Veuillez saisir un titre pour votre projet"),
	path: z.string().min(1, "Veuillez saisir l'emplacement du projet"),
});

type NewProjectForm = {
	title: string;
	path: string;
};

function NewProjectDialog({
	open,
	...props
}: React.ComponentProps<typeof Dialog>) {
	const hookForm = useForm<NewProjectForm>({
		resolver: zodResolver(schema),
		defaultValues: { title: "", path: "" },
	});

	const onSubmit: SubmitHandler<NewProjectForm> = (values) => {
		console.log(values);
	};

	useEffect(() => {
		if (open) {
			hookForm.reset();
		}
	}, [open, hookForm.reset]);

	console.log("formState", hookForm.formState.isValid, hookForm.formState);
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
							<HookDirectoryInput />
							<HookField.ErrorMessage />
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
