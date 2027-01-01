import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import { createPandocExporter, runPandoc } from "./pandoc-exporter";
import { findPandocRelease } from "./pandoc-release";

let dir: string;

beforeEach(async () => {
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

it("supprime une installation qui ne démarre pas", async () => {
	const release = findPandocRelease("linux", "x64");
	if (!release) throw new Error("absent");
	const root = join(dir, "pandoc");
	await mkdir(join(root, "3.15"), { recursive: true });
	await writeFile(join(root, "3.15", "pandoc"), "abîmé", { mode: 0o600 });
	const exporter = createPandocExporter({
		release,
		root,
		resources: dir,
		download: () => Promise.reject(new Error("inattendu")),
		getFallbackLanguage: () => "fr",
	});
	expect(await exporter.isInstalled()).toBe(true);
	const book = { title: "T", authors: [], language: null, nodes: [] };
	await expect(
		exporter.convert(book, "docx", new AbortController().signal),
	).rejects.toMatchObject({ code: "pandocUnusable" });
	expect(await readdir(root)).toEqual([]);
	expect(await exporter.isInstalled()).toBe(false);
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
