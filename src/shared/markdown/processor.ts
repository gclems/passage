import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified } from "unified";

// Les syntaxes maison (spans Pandoc, notes…) s'ajouteront ici sous forme de
// plugins : lecture et écriture passent toutes deux par ce processeur.
export const markdownProcessor = unified()
	.use(remarkParse)
	.use(remarkStringify, {
		// Sortie canonique (SPEC §6.1) : *italique*, **gras**, « * * * ».
		emphasis: "*",
		strong: "*",
		rule: "*",
		ruleSpaces: true,
		ruleRepetition: 3,
	})
	.freeze();
