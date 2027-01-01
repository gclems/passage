import type { Literal } from "mdast";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { type Processor, unified } from "unified";

/** Syntaxe Pandoc écrite telle quelle (cf. pandoc-syntax.ts). */
interface PandocSyntax extends Literal {
	type: "pandocSyntax";
}

declare module "mdast" {
	interface PhrasingContentMap {
		pandocSyntax: PandocSyntax;
	}
	interface RootContentMap {
		pandocSyntax: PandocSyntax;
	}
}

const pandocSyntax = Object.assign((node: PandocSyntax) => node.value, {
	// Premier caractère annoncé au texte qui précède. Un « [ » ferait échapper
	// le « ! » de « Viens ![^1] », par crainte d'une image.
	peek: () => "{",
});

/** « [^1]: mot » est une note, pas la définition d'un lien. */
function noLinkDefinitions(this: Processor): void {
	const data = this.data();
	data.micromarkExtensions ??= [];
	data.micromarkExtensions.push({ disable: { null: ["definition"] } });
}

// Lecture et écriture passent toutes deux par ce processeur.
export const markdownProcessor = unified()
	.use(remarkParse)
	.use(noLinkDefinitions)
	.use(remarkStringify, {
		// Sortie canonique (SPEC §6.1) : *italique*, **gras**, « * * * ».
		emphasis: "*",
		strong: "*",
		rule: "*",
		ruleSpaces: true,
		ruleRepetition: 3,
		handlers: { pandocSyntax },
	})
	.freeze();
