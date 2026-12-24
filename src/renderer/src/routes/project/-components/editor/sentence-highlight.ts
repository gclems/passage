import { sentenceRanges } from "@shared/markdown/sentences";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

type Range = { from: number; to: number };
type Point = { x: number; y: number };

const key = new PluginKey<Range | null>("sentenceHighlight");

/**
 * Met en avant la phrase survolée. Purement visuel (une décoration) : ni le
 * document ni l'historique d'annulation ne changent.
 */
export const SentenceHighlight = Extension.create({
	name: "sentenceHighlight",

	addProseMirrorPlugins() {
		let pointer: Point | null = null;
		// Position de la souris à la dernière frappe : Chromium émet un mousemove
		// quand le texte bouge sous une souris immobile, à ne pas prendre en compte.
		let typedAt: Point | null = null;

		return [
			new Plugin<Range | null>({
				key,
				state: {
					init: () => null,
					apply(tr, current) {
						if (tr.docChanged || !tr.selection.empty) return null;
						const range: Range | null | undefined = tr.getMeta(key);
						return range === undefined ? current : range;
					},
				},
				view: () => ({
					update(view, previous) {
						if (!view.state.doc.eq(previous.doc)) typedAt = pointer;
					},
				}),
				props: {
					decorations(state) {
						const range = key.getState(state);
						if (!range) return null;
						return DecorationSet.create(state.doc, [
							Decoration.inline(range.from, range.to, {
								class: "sentence-highlight",
							}),
						]);
					},
					handleDOMEvents: {
						mousemove(view, event) {
							pointer = { x: event.clientX, y: event.clientY };
							if (typedAt?.x === pointer.x && typedAt.y === pointer.y) return;
							typedAt = null;
							const selecting =
								event.buttons !== 0 || !view.state.selection.empty;
							highlight(view, selecting ? null : sentenceAt(view, pointer));
						},
						mouseleave(view) {
							highlight(view, null);
						},
					},
				},
			}),
		];
	},
});

function highlight(view: EditorView, range: Range | null): void {
	const current = key.getState(view.state);
	if (current?.from === range?.from && current?.to === range?.to) return;
	view.dispatch(view.state.tr.setMeta(key, range));
}

function sentenceAt(view: EditorView, point: Point): Range | null {
	const found = view.posAtCoords({ left: point.x, top: point.y });
	if (!found) return null;
	const $pos = view.state.doc.resolve(found.pos);
	const { parent, parentOffset } = $pos;
	if (!parent.isTextblock) return null;

	// Un caractère par position : un saut de ligne compte pour une espace.
	const text = parent.textBetween(0, parent.content.size, undefined, " ");
	const sentence = sentenceRanges(text).find(({ end }) => parentOffset <= end);
	if (!sentence) return null;

	const range = {
		from: $pos.start() + sentence.start,
		to: $pos.start() + sentence.end,
	};
	return isOver(view, range, point) ? range : null;
}

/** posAtCoords renvoie la position la plus proche, même depuis une marge. */
function isOver(view: EditorView, { from, to }: Range, point: Point): boolean {
	const start = view.domAtPos(from, 1);
	const end = view.domAtPos(to, -1);
	const range = document.createRange();
	range.setStart(start.node, start.offset);
	range.setEnd(end.node, end.offset);

	// Les rectangles ne couvrent pas l'interligne : sans marge, le surlignage
	// clignoterait en passant d'une ligne à l'autre.
	const lineHeight = Number.parseFloat(getComputedStyle(view.dom).lineHeight);
	return Array.from(range.getClientRects()).some((rect) => {
		const margin = Math.max(0, (lineHeight - rect.height) / 2) || 0;
		return (
			point.x >= rect.left &&
			point.x <= rect.right &&
			point.y >= rect.top - margin &&
			point.y <= rect.bottom + margin
		);
	});
}
