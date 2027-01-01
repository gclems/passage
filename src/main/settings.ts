import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { app } from "electron";

import { writeAtomic } from "./write-atomic";

// Réglages de l'application, communs à tous les projets.
function settingsFile(): string {
	return join(app.getPath("userData"), "settings.json");
}

export async function readSettings(): Promise<Record<string, unknown>> {
	try {
		return JSON.parse(await readFile(settingsFile(), "utf8"));
	} catch {
		return {};
	}
}

// Écritures en file : deux réglages changés coup sur coup ne doivent pas s'écraser.
let queue: Promise<unknown> = Promise.resolve();

/** Enregistre ces réglages sans toucher aux autres. */
export function writeSettings(changes: Record<string, unknown>): Promise<void> {
	const next = queue.then(async () => {
		const settings = { ...(await readSettings()), ...changes };
		await writeAtomic(settingsFile(), JSON.stringify(settings, null, "\t"));
	});
	queue = next.catch((error) => console.error(error));
	return next;
}
