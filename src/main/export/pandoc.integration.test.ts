import { mkdtemp, readFile, rm, truncate } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";

import { markdownToDoc } from "@shared/markdown";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ExportFormat } from "../../preload/exporter";
import { readZipEntries } from "./archive";
import type { Exporter } from "./exporter";
import { createPandocExporter } from "./pandoc-exporter";
import { findPandocRelease, PANDOC_VERSION } from "./pandoc-release";
import type { ExportBook, ExportNode } from "./read-book";

// Avec le vrai Pandoc, hors de la suite par défaut : télécharger l'archive
// officielle (pandoc-release.ts) pour cet ordinateur, puis
//   PASSAGE_PANDOC_ARCHIVE=<archive> pnpm test pandoc.integration
const archive = process.env.PASSAGE_PANDOC_ARCHIVE;

const scene = (markdown: string): ExportNode => ({
	title: "Titre de scène",
	hasHeading: false,
	body: markdownToDoc(markdown),
	children: [],
});
const chapter = (
	title: string,
	markdown: string,
	children: ExportNode[] = [],
): ExportNode => ({
	title,
	hasHeading: true,
	body: markdownToDoc(markdown),
	children,
});

const LITERAL =
	"\"Droits\" 'simples' -- ... @nom #1 $x$ H~2~O <b>brut</b> « insécable\u00A0» fine\u202F!";

const book: ExportBook = {
	title: "L'été & l'hiver",
	authors: ["Ana B.", "Bob C."],
	language: "fr",
	nodes: [
		chapter("Partie 1", "", [
			chapter("Chapitre 1", "Chapeau.", [
				scene(
					"*Italique* et **gras** [Petites]{.smallcaps}[^1] [Alice]{ref=chars.alice}.\n\n[^1]: Note une.",
				),
				scene("> Citation\\\n> suite\n\nEncore[^1].\n\n[^1]: Note deux."),
			]),
			{
				...chapter("Chapitre 2", ""),
				body: {
					type: "doc",
					content: [
						{ type: "paragraph", content: [{ type: "text", text: LITERAL }] },
					],
				},
			},
		]),
	],
};

describe.skipIf(!archive)(`avec Pandoc ${PANDOC_VERSION}`, () => {
	let root: string;
	let exporter: Exporter;
	const { signal } = new AbortController();

	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), "passage-integration-"));
		const release = findPandocRelease(process.platform, process.arch);
		if (!release || !archive) throw new Error("Pas de Pandoc ici");
		const content = await readFile(archive);
		exporter = createPandocExporter({
			release,
			root: join(root, "pandoc"),
			resources: join(process.cwd(), "resources", "export"),
			download: async () => new Response(Uint8Array.from(content)),
			getFallbackLanguage: () => "en",
		});
		await exporter.install(signal, () => undefined);
	}, 60_000);

	afterAll(() => rm(root, { recursive: true, force: true }));

	async function convert(
		format: ExportFormat,
		content = book,
	): Promise<Map<string, string>> {
		const output = Buffer.from(await exporter.convert(content, format, signal));
		return new Map(
			readZipEntries(output).map(({ name, method, data }) => [
				name,
				(method === 0 ? data : inflateRawSync(data)).toString("utf8"),
			]),
		);
	}

	const decode = (xml: string) =>
		xml
			.replace(/<[^>]+>/g, "")
			.replaceAll("&quot;", '"')
			.replaceAll("&#39;", "'")
			.replaceAll("&#160;", "\u00A0")
			.replaceAll("&#8239;", "\u202F")
			.replaceAll("&lt;", "<")
			.replaceAll("&gt;", ">")
			.replaceAll("&amp;", "&");

	it("crée un DOCX stylé, avec de vraies notes", async () => {
		const files = await convert("docx");
		const xml = files.get("word/document.xml") ?? "";
		for (const style of ["Title", "Author", "Heading1", "Heading2"]) {
			expect(xml).toContain(`<w:pStyle w:val="${style}" />`);
		}
		expect(decode(xml)).toContain(LITERAL);
		expect(decode(xml)).not.toMatch(/Titre de scène|ref=|\[\^1\]/);
		expect(xml).toMatch(/<w:i \/>.*?Italique/s);
		expect(xml).toMatch(/<w:b \/>.*?gras/s);
		expect(xml).toMatch(/<w:smallCaps \/>.*?Petites/s);
		expect(xml).toMatch(/Citation.*?<w:br \/>.*?suite/s);
		expect(xml.match(/<w:pStyle w:val="SceneBreak" \/>/g)).toHaveLength(1);
		expect(xml.match(/<w:footnoteReference /g)).toHaveLength(2);
		const notes = decode(files.get("word/footnotes.xml") ?? "");
		expect(notes).toMatch(/Note une\..*Note deux\./s);
		expect(files.get("word/styles.xml")).toContain("Times New Roman");
		expect(files.get("word/styles.xml")).toMatch(/<w:lang [^>]*w:val="fr/);
		expect(files.get("docProps/core.xml")).toContain("Ana B.");
	}, 30_000);

	it("crée un EPUB d'une page par titre, avec sa table des matières", async () => {
		const files = await convert("epub");
		expect([...files.keys()][0]).toBe("mimetype");
		const pages = [...files].filter(([name]) => /text\/ch\d+/.test(name));
		expect(
			pages.map(([, html]) => html.match(/<h\d[^>]*>.*?<\/h\d>/g)?.map(decode)),
		).toEqual([["Partie 1"], ["Chapitre 1"], ["Chapitre 2"]]);
		expect(decode(files.get("EPUB/nav.xhtml") ?? "")).toMatch(
			/Partie 1.*Chapitre 1.*Chapitre 2/s,
		);
		const opf = files.get("EPUB/content.opf") ?? "";
		expect(opf).toContain("<dc:language>fr</dc:language>");
		expect(decode(opf)).toMatch(/L'été & l'hiver.*Ana B\..*Bob C\./s);
		expect(decode(pages[2][1])).toContain(LITERAL);
		expect(pages[1][1]).toMatch(/<em>Italique<\/em>.*<strong>gras<\/strong>/);
		expect(pages[1][1]).toContain("<hr />");
		expect(pages[1][1]).toContain("text-indent: 1.5em");
		expect(decode(pages[1][1])).toMatch(/Note une\..*Note deux\./s);
	}, 30_000);

	// L'aperçu ajoute ce titre de la même façon (paginate.ts).
	it.each([
		["une scène", [scene("Texte."), chapter("Un", "")], ["Un"]],
		["rien", [], []],
	])(
		"commence par le titre du tome un EPUB dont le premier bloc est %s",
		async (_, nodes, others) => {
			const files = await convert("epub", { ...book, nodes });
			const titles = [...files]
				.filter(([name]) => /text\/ch\d+/.test(name))
				.map(([, html]) => html.match(/<h\d[^>]*>.*?<\/h\d>/g)?.map(decode));
			const expected = [book.title, ...others];
			expect(titles).toEqual(expected.map((title) => [title]));
			const toc = files
				.get("EPUB/nav.xhtml")
				?.match(/<nav[^>]*id="toc".*<\/nav>/);
			expect(toc?.[0].match(/<a [^>]*>.*?<\/a>/g)?.map(decode)).toEqual(
				expected,
			);
		},
		30_000,
	);

	// En dernier : l'installation est supprimée.
	it.each([0, 1000, 5_000_000, 100_000_000])(
		"remplace un exécutable tronqué à %i octets",
		async (size) => {
			const executable = join(
				root,
				"pandoc",
				PANDOC_VERSION,
				process.platform === "win32" ? "pandoc.exe" : "pandoc",
			);
			await truncate(executable, size);
			await expect(
				exporter.convert(book, "docx", signal),
			).rejects.toMatchObject({ code: "pandocDamaged" });
			expect(await exporter.isInstalled()).toBe(false);
			await exporter.install(signal, () => undefined);
			expect((await convert("docx")).has("word/document.xml")).toBe(true);
		},
		30_000,
	);
});
