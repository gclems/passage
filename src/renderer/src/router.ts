import { createMemoryHistory, createRouter } from "@tanstack/react-router";

import { routeTree } from "@/routeTree.gen";

// En production la page est servie en file:// : pas d'historique navigateur,
// l'historique de navigation est gardé en mémoire.
const history = createMemoryHistory({ initialEntries: ["/home/"] });

export const router = createRouter({ routeTree, history });

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
