import type { ExportErrorCode } from "../../preload/exporter";

/** Échec d'un export, dont le renderer traduit le code. */
export class ExportError extends Error {
	readonly code: ExportErrorCode;

	constructor(code: ExportErrorCode, detail = "", options?: ErrorOptions) {
		super(`${code} ${detail}`.trimEnd(), options);
		this.name = "ExportError";
		this.code = code;
	}
}

// Codes système traduisibles pour l'utilisateur ; les autres donnent « unknown ».
const SYSTEM_ERRORS: Record<string, ExportErrorCode | undefined> = {
	EACCES: "permissionDenied",
	EPERM: "permissionDenied",
	EROFS: "permissionDenied",
	ENOSPC: "diskFull",
	EDQUOT: "diskFull",
};

export function toExportError(error: unknown): ExportError {
	if (error instanceof ExportError) return error;
	const { code = "", message = String(error) } = error as NodeJS.ErrnoException;
	return new ExportError(SYSTEM_ERRORS[code] ?? "unknown", message, {
		cause: error,
	});
}
