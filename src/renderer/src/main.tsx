import { StrictMode } from "react";

import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";

import "@/assets/main.css";
import { router } from "@/router";

const rootElement = document.getElementById("root");
if (!rootElement) {
	throw new Error("Élément #root introuvable");
}

createRoot(rootElement).render(
	<StrictMode>
		<RouterProvider router={router} />
	</StrictMode>,
);
