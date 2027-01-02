import { markdownToDoc } from "@shared/markdown";
import * as textCount from "@shared/text-count";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	createFileCounter,
	type FileCounts,
	totalCount,
} from "@/routes/project/-hooks/count-files";

const files = (bodies: Record<string, string | null>) =>
	Object.entries(bodies).map(([filePath, body]) => ({ filePath, body }));
const words = (counts: FileCounts) =>
	Object.fromEntries(
		[...counts].map(([path, { count }]) => [path, count.words]),
	);

describe("compte des fichiers", () => {
	beforeEach(() => {
		// Chaque fichier à compter rend la main à l'interface.
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => {
			now += 100;
			return now;
		});
	});
	afterEach(() => vi.restoreAllMocks());

	it("un calcul dépassé ne change pas les comptes du suivant", async () => {
		const countDoc = vi.spyOn(textCount, "countDoc");
		const count = createFileCounter();
		const first = count(files({ a: "Un.", b: "Un.", c: "Un.", d: "Un." }));
		const second = count(
			files({ a: "Un.", b: "Un deux.", c: "Un deux trois.", d: "Un deux." }),
		);
		await first;
		expect(words(await second)).toEqual({ a: 1, b: 2, c: 3, d: 2 });
		// Arrêté dès que l'autre a commencé : lui seul a compté.
		expect(countDoc).toHaveBeenCalledTimes(4);
		// Les comptes gardés pour plus tard sont justes aussi.
		expect(
			words(await count(files({ b: "Un deux.", c: "Un.", d: "Un deux." }))),
		).toEqual({ b: 2, c: 1, d: 2 });
	});

	it("ne recompte que les fichiers changés, et oublie les autres", async () => {
		const countDoc = vi.spyOn(textCount, "countDoc");
		const count = createFileCounter();
		await count(files({ a: "Un.", b: "Un.", c: null }));
		expect(countDoc).toHaveBeenCalledTimes(2);
		expect(words(await count(files({ a: "Un.", b: "Un deux." })))).toEqual({
			a: 1,
			b: 2,
		});
		expect(countDoc).toHaveBeenCalledTimes(3);
		expect(words(await count(files({ b: "Un deux." })))).toEqual({ b: 2 });
		expect(countDoc).toHaveBeenCalledTimes(3);
		await count(files({ a: "Un.", b: "Un deux." }));
		expect(countDoc).toHaveBeenCalledTimes(4);
	});
});

describe("total de plusieurs fichiers", () => {
	const listed = files({ chapter: "Un deux.", scene: "Un.", absent: null });

	it("additionne les fichiers, sans ceux qui sont illisibles", async () => {
		const counts = await createFileCounter()(listed);
		expect(totalCount(listed, counts, {})?.words).toBe(3);
		expect(totalCount([], counts, {})?.words).toBe(0);
	});

	it("compte un document ouvert tel qu'il est dans l'éditeur", async () => {
		const counts = await createFileCounter()(listed);
		const schema = getSchema(editorExtensions({ placeholder: "" }));
		const doc = schema.nodeFromJSON(markdownToDoc("Un deux trois quatre."));
		expect(totalCount(listed, counts, { scene: { doc } })?.words).toBe(6);
		expect(totalCount(listed, new Map(), { scene: { doc } })).toBeNull();
	});

	it("attend le compte d'un fichier qui a changé", async () => {
		const counts = await createFileCounter()(listed);
		const changed = files({ chapter: "Un.", scene: "Un." });
		expect(totalCount(changed, counts, {})).toBeNull();
	});
});
