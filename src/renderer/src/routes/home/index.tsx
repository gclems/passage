import { useState } from "react";

import {
	Folder02Icon,
	PenToolAddIcon,
	Settings01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import Logo from "@/assets/logo.png";
import {
	type Shortcut,
	useShortcut,
	useShortcutLabel,
} from "@/hooks/use-shortcut";
import { HomeButton } from "@/routes/home/_components/home-button";
import { NewProjectDialog } from "@/routes/home/_components/new-project-dialog";
import { useSettingsDialogStore } from "@/stores/settings-dialog";

const NEW_PROJECT_SHORTCUT: Shortcut = { code: "KeyN", mod: true };
const OPEN_PROJECT_SHORTCUT: Shortcut = { code: "KeyO", mod: true };

export const Route = createFileRoute("/home/")({
	component: HomeScreen,
});

function HomeScreen(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();

	const [newProjectDialogOpened, setNewProjectDialogOpened] = useState(false);
	const openSettings = useSettingsDialogStore((state) => state.open);

	async function openProject(): Promise<void> {
		const path = await window.api.pickProject();
		if (path) navigate({ to: "/project", search: { path } });
	}

	useShortcut(NEW_PROJECT_SHORTCUT, () => setNewProjectDialogOpened(true));
	const newProjectShortcut = useShortcutLabel(NEW_PROJECT_SHORTCUT);
	const openProjectShortcut = useShortcutLabel(OPEN_PROJECT_SHORTCUT);

	return (
		<>
			<main className="relative flex h-full w-full flex-col gap-12 p-12">
				<h1 className="text-center font-passage font-semibold text-5xl text-primary">
					<img src={Logo} alt="()" className="mx-auto block h-12" />
					Passage
				</h1>

				<Button
					variant="outlined"
					square
					className="absolute top-4 right-4"
					onClick={openSettings}
				>
					<HugeiconsIcon icon={Settings01Icon} />
				</Button>

				<div className="flex items-center justify-center gap-x-8">
					<HomeButton onClick={() => setNewProjectDialogOpened(true)}>
						<HomeButton.Icon icon={PenToolAddIcon} />
						<HomeButton.Title>{t("home.newProject")}</HomeButton.Title>
						<HomeButton.Shortcut>{newProjectShortcut}</HomeButton.Shortcut>
					</HomeButton>

					<HomeButton onClick={openProject}>
						<HomeButton.Icon icon={Folder02Icon} />
						<HomeButton.Title>{t("home.openProject")}</HomeButton.Title>
						<HomeButton.Shortcut>{openProjectShortcut}</HomeButton.Shortcut>
					</HomeButton>
				</div>

				<div className="space-y-4">
					<h2 className="">{t("home.recentProjects")}</h2>
					<div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{Array.from({ length: 7 }).map((_, index) => (
							<HomeButton
								render={
									<Link
										to="/project"
										search={{
											path: `c:/users/gclems/Documents/Projets/project_${index + 1}`,
										}}
									/>
								}
								// biome-ignore lint/suspicious/noArrayIndexKey: Just for tests
								key={index}
								className="w-full"
							>
								<HomeButton.Title>Projet {index + 1}</HomeButton.Title>
								<HomeButton.Subtitle trancateStart>
									c:/users/gclems/Documents/Projets/project_{index + 1}
								</HomeButton.Subtitle>
							</HomeButton>
						))}
					</div>
				</div>
			</main>
			<NewProjectDialog
				open={newProjectDialogOpened}
				onOpenChange={setNewProjectDialogOpened}
				onCreated={(path) => {
					setNewProjectDialogOpened(false);
					navigate({ to: "/project", search: { path } });
				}}
			/>
		</>
	);
}
