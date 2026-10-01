import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/project")({
	component: ProjectWorkspace,
});

function ProjectWorkspace(): React.JSX.Element {
	return (
		<main>
			<h1>Espace de travail</h1>
			<Link to="/">Retour à l'accueil</Link>
		</main>
	);
}
