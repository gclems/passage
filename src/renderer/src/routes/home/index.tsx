import { useEffect, useState } from "react";

import {
	Cancel01Icon,
	Folder02Icon,
	PenToolAddIcon,
	Settings01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button, Tooltip } from "shanty-ui";

import Logo from "@/assets/logo.png";
import {
	type Shortcut,
	useShortcut,
	useShortcutLabel,
} from "@/hooks/use-shortcut";
import { HomeButton } from "@/routes/home/_components/home-button";
import { NewProjectDialog } from "@/routes/home/_components/new-project-dialog";
import { useSettingsDialogStore } from "@/stores/settings-dialog";

type RecentProject = Awaited<
	ReturnType<Window["api"]["recentProjects"]["list"]>
>[number];

/** Dossier du projet, à partir du chemin de son fichier .passage. */
function projectDirectory(projectFile: string): string {
	return projectFile.replace(/[\\/][^\\/]*$/, "");
}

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
	const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);

	useEffect(() => {
		let cancelled = false;
		window.api.recentProjects.list().then((list) => {
			if (!cancelled) setRecentProjects(list);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	async function removeRecentProject(path: string): Promise<void> {
		await window.api.recentProjects.remove(path);
		setRecentProjects((list) => list.filter((entry) => entry.path !== path));
	}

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

				{recentProjects.length > 0 && (
					<div className="space-y-4">
						<h2 className="">{t("home.recentProjects")}</h2>
						<div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{recentProjects.map((project) =>
								project.exists ? (
									<HomeButton
										key={project.path}
										render={
											<Link to="/project" search={{ path: project.path }} />
										}
										className="w-full"
									>
										<HomeButton.Title>{project.title}</HomeButton.Title>
										<HomeButton.Subtitle trancateStart>
											{projectDirectory(project.path)}
										</HomeButton.Subtitle>
									</HomeButton>
								) : (
									<HomeButton
										key={project.path}
										render={<div />}
										className="w-full pr-12 opacity-50 hover:border-border"
									>
										<HomeButton.Title>{project.title}</HomeButton.Title>
										<HomeButton.Subtitle>
											{t("home.missingProject")}
										</HomeButton.Subtitle>
										<Tooltip content={t("home.removeRecent")}>
											<Button
												variant="ghost"
												square
												className="absolute top-1/2 right-2 -translate-y-1/2"
												aria-label={t("home.removeRecent")}
												onClick={() => removeRecentProject(project.path)}
											>
												<HugeiconsIcon icon={Cancel01Icon} />
											</Button>
										</Tooltip>
									</HomeButton>
								),
							)}
						</div>
					</div>
				)}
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
