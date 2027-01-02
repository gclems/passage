// Reconstruit resources/export/reference.docx, qui donne leur mise en forme aux
// DOCX exportés, à partir du modèle par défaut de Pandoc :
//   node scripts/build-reference-docx.mjs <chemin de pandoc>
// À relancer après un changement de version de Pandoc ou de style. L'aperçu reprend
// ces valeurs (preview-docx.css, paginate.ts) : les y reporter aussi.

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, inflateRawSync } from "node:zlib";

import { readZipEntries } from "../src/main/export/archive.ts";

const pandoc = process.argv[2];
if (!pandoc) throw new Error("Indiquer le chemin de l'exécutable de Pandoc");

const source = execFileSync(pandoc, [
	"--print-default-data-file",
	"reference.docx",
]);
const files = new Map(
	readZipEntries(source).map(({ name, method, data }) => [
		name,
		method === 0 ? data : inflateRawSync(data),
	]),
);

/** Remplace dans un fichier, et échoue si Pandoc a changé son modèle. */
function edit(name, change) {
	const before = files.get(name)?.toString("utf8") ?? "";
	const after = change(before);
	if (after === before) throw new Error(`Rien à changer dans ${name}`);
	files.set(name, Buffer.from(after));
}

const FONT =
	'<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman" />';

function size(points) {
	return `<w:sz w:val="${points * 2}" /><w:szCs w:val="${points * 2}" />`;
}

function style(id, name, { basedOn, next, paragraph = "", run = "" }) {
	return [
		`<w:style w:type="paragraph" w:styleId="${id}">`,
		`<w:name w:val="${name}" />`,
		basedOn ? `<w:basedOn w:val="${basedOn}" />` : "",
		next ? `<w:next w:val="${next}" />` : "",
		"<w:qFormat />",
		`<w:pPr>${paragraph}</w:pPr>`,
		`<w:rPr>${run}</w:rPr>`,
		"</w:style>",
	].join("");
}

// Aligné à gauche : justifié, Word étirerait les lignes coupées par un saut (vers,
// lettres). Interligne en 240es de ligne, retraits en 20es de point (567 : 1 cm).
const HEADING = { basedOn: "Normal", next: "BodyText" };
const styles = {
	BodyText: style("BodyText", "Body Text", {
		basedOn: "Normal",
		paragraph:
			'<w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto" /><w:ind w:firstLine="567" />',
	}),
	Title: style("Title", "Title", {
		...HEADING,
		paragraph:
			'<w:spacing w:before="4800" w:after="480" /><w:jc w:val="center" />',
		run: `<w:b />${size(28)}`,
	}),
	Author: style("Author", "Author", {
		...HEADING,
		paragraph:
			'<w:spacing w:before="0" w:after="120" /><w:jc w:val="center" />',
		run: size(16),
	}),
	BlockText: style("BlockText", "Block Text", {
		basedOn: "BodyText",
		next: "BodyText",
		paragraph:
			'<w:spacing w:before="120" w:after="120" w:line="360" w:lineRule="auto" /><w:ind w:left="1134" w:right="567" w:firstLine="0" />',
	}),
	FootnoteText: style("FootnoteText", "footnote text", {
		basedOn: "Normal",
		paragraph: '<w:spacing w:after="40" />',
		run: size(10),
	}),
};
for (const level of [1, 2, 3, 4, 5, 6]) {
	// Partie ou chapitre : nouvelle page. Plus bas, le texte continue.
	const isPage = level <= 2;
	styles[`Heading${level}`] = style(`Heading${level}`, `heading ${level}`, {
		...HEADING,
		paragraph: `<w:keepNext /><w:keepLines />${isPage ? "<w:pageBreakBefore />" : ""}<w:spacing w:before="${isPage ? 1200 : 480}" w:after="${isPage ? 600 : 240}" /><w:jc w:val="center" /><w:outlineLvl w:val="${level - 1}" />`,
		run: `<w:b />${size([20, 16, 14, 13, 12, 12][level - 1])}`,
	});
}
const sceneBreak = style("SceneBreak", "Scene Break", {
	basedOn: "Normal",
	next: "BodyText",
	paragraph:
		'<w:spacing w:before="240" w:after="240" w:line="360" w:lineRule="auto" /><w:jc w:val="center" />',
}).replace("<w:style ", '<w:style w:customStyle="1" ');

edit("word/styles.xml", (xml) => {
	let result = xml
		.replace(/(<w:rPrDefault>\s*<w:rPr>\s*)<w:rFonts[^>]*\/>/, `$1${FONT}`)
		.replace(/<w:spacing w:after="200" \/>/, '<w:spacing w:after="0" />');
	for (const [id, replacement] of Object.entries(styles)) {
		const pattern = new RegExp(
			`<w:style\\s[^>]*w:styleId="${id}"[^>]*>[\\s\\S]*?</w:style>`,
		);
		if (!pattern.test(result)) throw new Error(`Style absent : ${id}`);
		result = result.replace(pattern, replacement);
	}
	return result.replace("</w:styles>", `${sceneBreak}</w:styles>`);
});

// Page A4, marges de 2,5 cm, numéro en pied de page sauf sur la première.
const NAMESPACES =
	'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
files.set(
	"word/footer1.xml",
	Buffer.from(
		`<?xml version="1.0" encoding="UTF-8"?>\n<w:ftr ${NAMESPACES}><w:p><w:pPr><w:jc w:val="center" /></w:pPr><w:r><w:fldChar w:fldCharType="begin" /></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate" /></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end" /></w:r></w:p></w:ftr>`,
	),
);
edit("[Content_Types].xml", (xml) =>
	xml.replace(
		"</Types>",
		'<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml" /></Types>',
	),
);
edit("word/_rels/document.xml.rels", (xml) =>
	xml.replace(
		"</Relationships>",
		'<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Id="rId40" Target="footer1.xml" /></Relationships>',
	),
);
edit("word/document.xml", (xml) =>
	xml.replace(
		/<w:sectPr\b[\s\S]*?(?:<\/w:sectPr>|\/>)(?=\s*<\/w:body>)/,
		'<w:sectPr><w:footerReference w:type="default" r:id="rId40" /><w:pgSz w:w="11906" w:h="16838" /><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0" /><w:titlePg /></w:sectPr>',
	),
);

/** Archive zip sans compression ni date : le même contenu donne le même fichier. */
function zip(entries) {
	const body = [];
	const directory = [];
	let offset = 0;
	for (const [path, data] of entries) {
		const name = Buffer.from(path);
		const common = Buffer.alloc(26);
		common.writeUInt16LE(20, 0);
		common.writeUInt16LE(0x0800, 2);
		// 1er janvier 1980, première date possible.
		common.writeUInt16LE(0x21, 8);
		common.writeUInt32LE(crc32(data), 10);
		common.writeUInt32LE(data.length, 14);
		common.writeUInt32LE(data.length, 18);
		common.writeUInt16LE(name.length, 22);
		const tail = Buffer.alloc(14);
		tail.writeUInt32LE(offset, 10);
		body.push(Buffer.from("PK\x03\x04"), common, name, data);
		directory.push(Buffer.from("PK\x01\x02\x14\0"), common, tail, name);
		offset += 30 + name.length + data.length;
	}
	const size = Buffer.concat(directory).length;
	const end = Buffer.alloc(22);
	end.write("PK\x05\x06");
	end.writeUInt16LE(entries.length, 8);
	end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(size, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...body, ...directory, end]);
}

writeFileSync(
	join(import.meta.dirname, "../resources/export/reference.docx"),
	zip([...files].filter(([name]) => !name.endsWith("/"))),
);
