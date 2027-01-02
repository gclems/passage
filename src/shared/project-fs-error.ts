export const PROJECT_FS_ERROR_CODES = [
	"noProject",
	"invalidProjectFile",
	"newerFormat",
	"invalidPath",
	"invalidContent",
	"invalidConfig",
	"contentChanged",
	"alreadyExists",
	"notFound",
	"permissionDenied",
	"diskFull",
	"unknown",
] as const;

export type ProjectFsErrorCode = (typeof PROJECT_FS_ERROR_CODES)[number];

// Seul le message d'une erreur survit à l'IPC et au contextBridge : le code y
// est donc écrit, suivi d'un détail réservé aux journaux.
const CODE = /\[projectFs:(\w+)\]/;

export class ProjectFsError extends Error {
	constructor(code: ProjectFsErrorCode, detail = "", options?: ErrorOptions) {
		super(`[projectFs:${code}] ${detail}`.trimEnd(), options);
		this.name = "ProjectFsError";
	}
}

/**
 * Code d'une erreur de window.api.projectFs, à traduire avec la clé
 * project.fsErrors.<code>.
 */
export function projectFsErrorCode(error: unknown): ProjectFsErrorCode {
	const code = error instanceof Error ? CODE.exec(error.message)?.[1] : null;
	return PROJECT_FS_ERROR_CODES.find((known) => known === code) ?? "unknown";
}
