import { useState } from "react";

import { Folder02Icon, PenToolAddIcon } from "@hugeicons/core-free-icons";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";

import Logo from "@/assets/logo.png";
import { useShortcut } from "@/hooks/use-shortcut";
import { HomeButton } from "@/routes/home/_components/home-button";
import { NewProjectDialog } from "@/routes/home/_components/new-project-dialog";

export const Route = createFileRoute("/home/")({
	component: HomeScreen,
});

function HomeScreen(): React.JSX.Element {
	const navigate = useNavigate();

	const [newProjectDialogOpened, setNewProjectDialogOpened] = useState(false);

	async function openProject(): Promise<void> {
		const path = await window.api.pickProject();
		if (path) navigate({ to: "/project", search: { path } });
	}

	useShortcut({ code: "KeyN", mod: true }, () =>
		setNewProjectDialogOpened(true),
	);

	return (
		<>
			<main className="flex h-full w-full flex-col gap-12 p-12">
				<h1 className="text-center font-passage font-semibold text-5xl text-primary">
					<img src={Logo} alt="()" className="mx-auto block h-12" />
					Passage
				</h1>

				<div className="flex items-center justify-center gap-x-8">
					<HomeButton onClick={() => setNewProjectDialogOpened(true)}>
						<HomeButton.Icon icon={PenToolAddIcon} />
						<HomeButton.Title>Créer un nouveau projet</HomeButton.Title>
						<HomeButton.Shortcut>⌘+N</HomeButton.Shortcut>
					</HomeButton>

					<HomeButton onClick={openProject}>
						<HomeButton.Icon icon={Folder02Icon} />
						<HomeButton.Title>Ouvrir un projet</HomeButton.Title>
						<HomeButton.Shortcut>⌘+O</HomeButton.Shortcut>
					</HomeButton>
				</div>

				<div className="space-y-4">
					<h2 className="">Projets récents</h2>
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
