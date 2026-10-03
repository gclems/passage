import { resolve } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

// Code partagé entre main, preload et renderer (ex : traductions).
const sharedAlias = { "@shared": resolve("src/shared") };

export default defineConfig({
	main: {
		resolve: { alias: sharedAlias },
	},
	preload: {
		resolve: { alias: sharedAlias },
	},
	renderer: {
		resolve: {
			alias: {
				...sharedAlias,
				"@": resolve("src/renderer/src"),
			},
		},
		plugins: [
			// Doit précéder le plugin React.
			tanstackRouter({
				target: "react",
				routesDirectory: resolve("src/renderer/src/routes"),
				generatedRouteTree: resolve("src/renderer/src/routeTree.gen.ts"),
			}),
			react(),
			tailwindcss(),
		],
	},
});
