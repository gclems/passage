import { useEffect } from "react";

import {
	createRootRoute,
	Outlet,
	useLocation,
	useNavigate,
	useSearch,
} from "@tanstack/react-router";
import { ShantyRoot } from "shanty-ui";

import { SettingsDialog } from "@/components/settings-dialog";
import { UpdateIndicator } from "@/components/update-indicator";
import { UpdateToast } from "@/components/update-toast";
import { useSettingsDialogStore } from "@/stores/settings-dialog";

export const Route = createRootRoute({
	component: RootLayout,
});

function RootLayout(): React.JSX.Element {
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { path } = useSearch({ strict: false });
	const projectPath = pathname.startsWith("/project") ? (path ?? null) : null;

	// Ouverture d'un projet depuis le menu natif (Fichier > Ouvrir…) ou l'OS
	// (double-clic sur un fichier .passage). On s'abonne avant de réclamer le
	// fichier reçu au lancement, pour ne rater aucune ouverture.
	useEffect(() => {
		const open = (path: string): void => {
			navigate({ to: "/project", search: { path } });
		};
		const unsubscribe = window.api.onProjectOpen(open);
		window.api.takePendingProject().then((path) => {
			if (path) open(path);
		});
		return unsubscribe;
	}, [navigate]);

	// Fermeture du projet depuis le menu natif (Fichier > Fermer le projet).
	useEffect(
		() => window.api.onProjectClose(() => navigate({ to: "/home" })),
		[navigate],
	);

	// Ouverture des paramètres depuis le menu natif.
	useEffect(
		() =>
			window.api.onSettingsOpen(() => useSettingsDialogStore.getState().open()),
		[],
	);

	// Une page rechargée en mode concentration en est sortie : sans ce signal, la
	// fenêtre resterait en plein écran.
	useEffect(() => window.api.notifyFocusMode(false), []);

	// Le main adapte le menu natif à la page courante et sait quelles fenêtres
	// ont un projet ouvert (une ouverture depuis l'OS les évite).
	useEffect(() => {
		window.api.notifyRouteChange(pathname, projectPath);
	}, [pathname, projectPath]);

	return (
		<ShantyRoot tooltip toast>
			<Outlet />
			<SettingsDialog />
			<UpdateIndicator />
			<UpdateToast />
		</ShantyRoot>
	);
}
