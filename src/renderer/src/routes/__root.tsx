import { useEffect } from "react";

import {
	createRootRoute,
	Outlet,
	useLocation,
	useNavigate,
} from "@tanstack/react-router";
import { ShantyRoot } from "shanty-ui";

export const Route = createRootRoute({
	component: RootLayout,
});

function RootLayout(): React.JSX.Element {
	const navigate = useNavigate();
	const { pathname } = useLocation();

	// Ouverture d'un projet depuis le menu natif (Fichier > Ouvrir…).
	useEffect(
		() =>
			window.api.onProjectOpen((path) =>
				navigate({ to: "/project", search: { path } }),
			),
		[navigate],
	);

	// Fermeture du projet depuis le menu natif (Fichier > Fermer le projet).
	useEffect(
		() => window.api.onProjectClose(() => navigate({ to: "/home" })),
		[navigate],
	);

	// Le menu natif adapte ses entrées à la page courante.
	useEffect(() => {
		window.api.notifyRouteChange(pathname);
	}, [pathname]);

	return (
		<ShantyRoot tooltip toast>
			<Outlet />
		</ShantyRoot>
	);
}
