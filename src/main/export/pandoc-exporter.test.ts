import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createPandocExporter, runPandoc } from "./pandoc-exporter";
import { findPandocRelease, PANDOC_VERSION } from "./pandoc-release";
import { makeTarGz } from "./test-archives";

/** Erreur que le système oppose au lancement. */
const launch = vi.hoisted(() => ({ error: null as Error | null }));

vi.mock("node:child_process", async (importOriginal) => {
	const original = await importOriginal<typeof import("node:child_process")>();
	const execFile = (...args: unknown[]) => {
		if (launch.error) throw launch.error;
		return (original.execFile as (...args: unknown[]) => unknown)(...args);
	};
	return { ...original, execFile };
});

let dir: string;

beforeEach(async () => {
	launch.error = null;
	dir = await mkdtemp(join(tmpdir(), "passage-export-"));
});

afterEach(() => rm(dir, { recursive: true, force: true }));

/** Node tient la place de Pandoc. */
const run = (
	script: string,
	{
		signal = new AbortController().signal,
		timeoutMs = 10_000,
		args = [] as string[],
	} = {},
) =>
	runPandoc(process.execPath, {
		args: ["-e", script, "--", ...args],
		input: "entrée",
		directory: dir,
		signal,
		timeoutMs,
	});

it("passe entrée et arguments sans shell, et rend des octets", async () => {
	const output = await run(
		"process.stdin.on('data', (d) => process.stdout.write(Buffer.concat([d, Buffer.from([0, 255]), Buffer.from(process.argv[1])])))",
		{ args: ['$(id) & "x" %PATH%'] },
	);
	expect(output).toEqual(
		Buffer.concat([
			Buffer.from("entrée"),
			Buffer.from([0, 255]),
			Buffer.from('$(id) & "x" %PATH%'),
		]),
	);
});

it("signale un échec, un délai dépassé ou une annulation", async () => {
	await expect(
		run("console.error('détail'); process.exit(3)"),
	).rejects.toMatchObject({
		code: "conversionFailed",
		message: expect.stringContaining("détail"),
	});
	const forever = "setInterval(() => {}, 1000)";
	await expect(run(forever, { timeoutMs: 100 })).rejects.toMatchObject({
		code: "timeout",
	});
	const controller = new AbortController();
	setTimeout(() => controller.abort(), 100);
	await expect(run(forever, { signal: controller.signal })).rejects.toThrow(
		"abort",
	);
});

it("reconnaît un exécutable refusé dès le lancement", async () => {
	// Node lève alors l'erreur au lieu de la passer au rappel, comme pour EPERM
	// et EFTYPE sous Windows.
	const file = join(dir, "fichier");
	await writeFile(file, "");
	await expect(
		runPandoc(join(file, "pandoc"), {
			args: [],
			input: "",
			directory: dir,
			signal: new AbortController().signal,
			timeoutMs: 1000,
		}),
	).rejects.toMatchObject({ code: "pandocUnusable" });
});

it("reconnaît un exécutable qui n'écrit rien ou qui plante", async () => {
	await expect(run("")).rejects.toMatchObject({ code: "pandocUnusable" });
	// Signal, ou code 0xC0000005 sous Windows.
	const crash =
		"process.kill(process.pid, 'SIGKILL'); setTimeout(() => {}, 5000)";
	if (process.platform !== "win32") {
		await expect(run(crash)).rejects.toMatchObject({ code: "pandocUnusable" });
	}
});

/** Exporter dont le Pandoc installé a ce contenu. */
async function installFake(content: string) {
	const archive = makeTarGz([{ name: "p/pandoc", content }]);
	const exporter = createPandocExporter({
		release: {
			url: "https://example.org/pandoc.tar.gz",
			sha256: createHash("sha256").update(archive).digest("hex"),
			size: archive.length,
			archive: "tar.gz",
			executable: "p/pandoc",
			licenses: [],
		},
		root: dir,
		resources: dir,
		download: async () => new Response(Uint8Array.from(archive)),
		getFallbackLanguage: () => "fr",
	});
	const { signal } = new AbortController();
	await exporter.install(signal, () => undefined);
	const book = { title: "T", authors: [], language: null, nodes: [] };
	return {
		executable: join(dir, PANDOC_VERSION, "pandoc"),
		isInstalled: exporter.isInstalled,
		convert: () => exporter.convert(book, "docx", signal),
	};
}

it("garde un Pandoc sain après une erreur passagère au lancement", async () => {
	const pandoc = await installFake("sain");
	launch.error = Object.assign(new Error("spawn EBUSY"), { code: "EBUSY" });
	await expect(pandoc.convert()).rejects.toMatchObject({
		code: "pandocUnusable",
	});
	expect(await pandoc.isInstalled()).toBe(true);
});

it.skipIf(process.platform === "win32")(
	"garde un Pandoc sain arrêté par un signal",
	async () => {
		const pandoc = await installFake("#!/bin/sh\nkill -9 $$\n");
		await expect(pandoc.convert()).rejects.toMatchObject({
			code: "pandocUnusable",
		});
		expect(await pandoc.isInstalled()).toBe(true);
	},
);

it.each([
	["tronqué", (file: string) => writeFile(file, "sa")],
	["altéré sans changer de taille", (file: string) => writeFile(file, "sein")],
	["disparu", (file: string) => rm(file)],
])("supprime un Pandoc %s", async (_, damage) => {
	const pandoc = await installFake("sain");
	await damage(pandoc.executable);
	launch.error = Object.assign(new Error("spawn EFTYPE"), { code: "EFTYPE" });
	await expect(pandoc.convert()).rejects.toMatchObject({
		code: "pandocDamaged",
	});
	expect(await readdir(dir)).toEqual([]);
	expect(await pandoc.isInstalled()).toBe(false);
});

it("ne connaît que des archives officielles, avec leur empreinte", () => {
	for (const [platform, arch] of [
		["win32", "x64"],
		["darwin", "x64"],
		["darwin", "arm64"],
		["linux", "x64"],
		["linux", "arm64"],
	]) {
		const release = findPandocRelease(platform, arch);
		expect(release?.url).toMatch(
			/^https:\/\/github\.com\/jgm\/pandoc\/releases\/download\//,
		);
		expect(release?.sha256).toMatch(/^[0-9a-f]{64}$/);
	}
	expect(findPandocRelease("win32", "ia32")).toBeNull();
});
