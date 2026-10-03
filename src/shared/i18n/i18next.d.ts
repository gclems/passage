import "i18next";

import type { Translation } from "./locales/en";

// Rend les clés de t() vérifiées par TypeScript.
declare module "i18next" {
	interface CustomTypeOptions {
		resources: { translation: Translation };
	}
}
