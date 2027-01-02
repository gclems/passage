import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	LATE_DELAY_MS,
	watchLateSaves,
} from "@/routes/project/-hooks/late-saves";
import { attachDocument, useOpenDocumentsStore } from "@/stores/open-documents";

const A = "books/b1/a.md";
const B = "books/b1/b.md";

const createSchema = () => getSchema(editorExtensions({ placeholder: "" }));
const schema = createSchema();
const node = (text: string, from = schema) =>
	from.nodeFromJSON(markdownToDoc(text));
const store = useOpenDocumentsStore.getState;

let isLate: boolean;
let stop: () => void;

beforeEach(() => {
	vi.useFakeTimers();
	store().reset();
	attachDocument(A, node("A"));
	attachDocument(B, node("B"));
	isLate = false;
	stop = watchLateSaves((value) => {
		isLate = value;
	});
});

afterEach(() => {
	stop();
	vi.useRealTimers();
});

/**
 * Une frappe par seconde. Toutes les 10 s, ces documents sont enregistrés, avec
 * une frappe pendant l'écriture : ils restent modifiés.
 */
function type(paths: string[], seconds: number, saved: string[]): boolean {
	let wasLate = false;
	for (let second = 1; second <= seconds; second++) {
		for (const path of paths) {
			const written = store().documents[path].doc;
			store().setDoc(path, node(`${path} ${second}`));
			if (second % 10 === 0 && saved.includes(path)) {
				store().setSaved(path, written);
			}
		}
		vi.advanceTimersByTime(1_000);
		wasLate ||= isLate;
	}
	return wasLate;
}

it("ne signale rien pendant une frappe continue bien enregistrée", () => {
	expect(type([A], 120, [A])).toBe(false);
});

it("signale un document jamais enregistré, jusqu'à ce qu'il le soit", () => {
	type([A], 14, []);
	expect(isLate).toBe(false);
	type([A], 2, []);
	expect(isLate).toBe(true);
	store().setSaved(A, store().documents[A].doc);
	expect(isLate).toBe(false);
});

it("signale un échec pendant qu'un autre document s'enregistre", () => {
	type([A, B], 16, [B]);
	expect(isLate).toBe(true);
	type([B], 60, [B]);
	expect(isLate).toBe(true);
});

it("ne prend pas la réouverture d'un document pour un enregistrement", () => {
	store().setDoc(A, node("A modifié"));
	vi.advanceTimersByTime(LATE_DELAY_MS - 1);
	attachDocument(A, node("A", createSchema()));
	vi.advanceTimersByTime(1);
	expect(isLate).toBe(true);
});

it("suit aussi les résumés", () => {
	store().setSummary(A, { text: "un", base: "", conflict: null });
	vi.advanceTimersByTime(LATE_DELAY_MS - 1);
	store().setSummary(A, { text: "un deux", base: "un", conflict: null });
	vi.advanceTimersByTime(LATE_DELAY_MS - 1);
	expect(isLate).toBe(false);
	vi.advanceTimersByTime(1);
	expect(isLate).toBe(true);
});
