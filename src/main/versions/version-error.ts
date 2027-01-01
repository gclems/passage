import type { VersionErrorCode } from "../../preload/versions";

export class VersionFailure extends Error {
	constructor(
		readonly code: VersionErrorCode,
		detail = "",
		options?: ErrorOptions,
	) {
		super(`${code} ${detail}`.trimEnd(), options);
		this.name = "VersionFailure";
	}
}

const SYSTEM_ERRORS: Record<string, VersionErrorCode> = {
	EBUSY: "fileInUse",
	ETXTBSY: "fileInUse",
	EACCES: "permissionDenied",
	EPERM: process.platform === "win32" ? "fileInUse" : "permissionDenied",
	EROFS: "permissionDenied",
	ENOSPC: "diskFull",
	EDQUOT: "diskFull",
};

export function toVersionErrorCode(error: unknown): VersionErrorCode {
	if (error instanceof VersionFailure) return error.code;
	const { code = "" } = error as NodeJS.ErrnoException;
	return SYSTEM_ERRORS[code] ?? "unknown";
}

const RETRY_DELAYS_MS = [50, 100, 200, 400, 800];
const LOCKED_CODES = ["EBUSY", "EPERM", "EACCES"];

/**
 * Sous Windows, un antivirus ou OneDrive retient souvent un instant un fichier
 * qui vient de changer : on réessaie avant d'échouer.
 */
export async function withRetry<T>(
	task: () => Promise<T>,
	isWindows = process.platform === "win32",
): Promise<T> {
	for (const delay of isWindows ? RETRY_DELAYS_MS : []) {
		try {
			return await task();
		} catch (error) {
			const { code = "" } = error as NodeJS.ErrnoException;
			if (!LOCKED_CODES.includes(code)) throw error;
			await new Promise((resolve) => setTimeout(resolve, delay));
		}
	}
	return task();
}
