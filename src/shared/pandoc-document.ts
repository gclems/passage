// Représentation JSON des documents de Pandoc, réduite à ce que l'export produit
// (src/main/export/pandoc-ast.ts) et que l'aperçu dessine.

type Attributes = [id: string, classes: string[], values: [string, string][]];

export type Inline =
	| { t: "Str"; c: string }
	| { t: "Space" }
	| { t: "LineBreak" }
	| { t: "Emph" | "Strong" | "SmallCaps"; c: Inline[] }
	| { t: "Note"; c: Block[] };

export type Block =
	| { t: "Para"; c: Inline[] }
	| { t: "Header"; c: [number, Attributes, Inline[]] }
	| { t: "BlockQuote"; c: Block[] }
	| { t: "HorizontalRule" }
	| { t: "Div"; c: [Attributes, Block[]] };

export type MetaValue =
	| { t: "MetaInlines"; c: Inline[] }
	| { t: "MetaString"; c: string }
	| { t: "MetaList"; c: MetaValue[] };

export type PandocDocument = {
	"pandoc-api-version": number[];
	meta: Record<string, MetaValue>;
	blocks: Block[];
};
