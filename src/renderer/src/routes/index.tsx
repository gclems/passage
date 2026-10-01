import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
	component: HomeScreen,
});

function HomeScreen(): React.JSX.Element {
	return (
		<main>
			<h1>Passage</h1>
			<p>Projets récents</p>
			<Link to="/project">Ouvrir un projet</Link>
		</main>
	);
}
