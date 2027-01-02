import { beforeEach, describe, expect, it } from "vitest";

import { bars } from "@/routes/project/-hooks/use-workspace-shortcuts";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

const focusMode = () => useFocusModeStore.getState();
const search = () => useSearchStore.getState();
const shown = () => [focusMode().projectBarShown, focusMode().toolBarShown];
const layout = () => {
	const { projectBarOpened, toolBarOpened } = useLayoutStore.getState();
	return [projectBarOpened, toolBarOpened];
};

beforeEach(() => {
	search().reset();
	focusMode().setEnabled(false);
	useLayoutStore.setState({ projectBarOpened: true, toolBarOpened: false });
});

describe("barres", () => {
	it("sont masquées à chaque entrée, et comme avant à la sortie", () => {
		focusMode().setEnabled(true);
		expect(shown()).toEqual([false, false]);
		focusMode().toggleProjectBar();
		focusMode().toggleToolBar();
		expect(shown()).toEqual([true, true]);
		expect(layout()).toEqual([true, false]);

		focusMode().setEnabled(false);
		expect(layout()).toEqual([true, false]);
		focusMode().setEnabled(true);
		expect(shown()).toEqual([false, false]);
	});

	it("se masquent par la même commande, l'une sans l'autre", () => {
		focusMode().setEnabled(true);
		focusMode().toggleProjectBar();
		focusMode().toggleToolBar();
		focusMode().toggleProjectBar();
		expect(shown()).toEqual([false, true]);
		focusMode().toggleToolBar();
		expect(shown()).toEqual([false, false]);
	});
});

describe("raccourcis", () => {
	it("agissent sur les barres du mode concentration quand il est actif", () => {
		focusMode().setEnabled(true);
		bars().toggleProjectBar();
		bars().toggleToolBar();
		expect(shown()).toEqual([true, true]);
		expect(layout()).toEqual([true, false]);
	});

	it("agissent sur la disposition hors de ce mode", () => {
		bars().toggleProjectBar();
		bars().toggleToolBar();
		expect(layout()).toEqual([false, true]);
		expect(shown()).toEqual([false, false]);
	});
});

describe.each([false, true])(
	"recherche, barre de droite dépliée hors du mode : %s",
	(toolBarOpened) => {
		beforeEach(() => {
			useLayoutStore.setState({ toolBarOpened });
			focusMode().setEnabled(true);
		});

		it.each([false, true])(
			"la fermer remet la barre comme elle était : affichée %s",
			(isShown) => {
				if (isShown) focusMode().toggleToolBar();
				search().open("document");
				search().close();
				expect(shown()).toEqual([false, isShown]);
				expect(layout()).toEqual([true, toolBarOpened]);
			},
		);

		it.each([false, true])(
			"masquer la barre la ferme : affichée avant %s",
			(wasShown) => {
				if (wasShown) focusMode().toggleToolBar();
				search().open("document");
				focusMode().toggleToolBar();
				expect(search().opened).toBe(false);
				expect(shown()).toEqual([false, false]);
				expect(layout()).toEqual([true, toolBarOpened]);
			},
		);

		it("n'est pas fermée par la barre du projet", () => {
			search().open("document");
			focusMode().toggleProjectBar();
			expect(search().opened).toBe(true);
		});
	},
);
