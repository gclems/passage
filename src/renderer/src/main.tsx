import { StrictMode } from "react";

import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";

import "@/assets/main.css";
import { setupI18n } from "@/i18n";
import { router } from "@/router";

const rootElement = document.getElementById("root");
if (!rootElement) {
	throw new Error("Élément #root introuvable");
}

// Avant le premier rendu, pour ne pas afficher une autre langue un instant.
await setupI18n();

createRoot(rootElement).render(
	<StrictMode>
		<RouterProvider router={router} />
	</StrictMode>,
);
