import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import { runExclusive } from "./project-queue";

let root: string;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "passage-queue-"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

it("attend la tâche en cours, même demandée par un autre chemin", async () => {
	const other = join(root, "lien");
	symlinkSync(root, other, "junction");
	const steps: string[] = [];
	let finish: () => void = () => undefined;
	const restoring = runExclusive(root, async () => {
		steps.push("restauration");
		await new Promise<void>((resolve) => {
			finish = resolve;
		});
		steps.push("fin");
	});
	const writing = runExclusive(other, async () => {
		steps.push("écriture");
	});
	await expect.poll(() => steps).toEqual(["restauration"]);
	finish();
	await Promise.all([restoring, writing]);
	expect(steps).toEqual(["restauration", "fin", "écriture"]);
});

it("continue après un échec, rendu à celui qui l'a demandé", async () => {
	const failed = runExclusive(root, async () => {
		throw new Error("disque plein");
	});
	const next = runExclusive(root, async () => "écrit");
	await expect(failed).rejects.toThrow("disque plein");
	await expect(next).resolves.toBe("écrit");
});

it("garde l'ordre des demandes", async () => {
	const order: number[] = [];
	const numbers = Array.from({ length: 50 }, (_, index) => index);
	await Promise.all(
		numbers.map((index) =>
			runExclusive(root, async () => {
				order.push(index);
			}),
		),
	);
	expect(order).toEqual(numbers);
});
