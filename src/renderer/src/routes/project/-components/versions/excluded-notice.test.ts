import { createElement } from "react";

import { en } from "@shared/i18n/locales/en";
import { fr } from "@shared/i18n/locales/fr";
import { createInstance } from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it } from "vitest";

import {
	type ExcludedDocument,
	ExcludedNotice,
} from "@/routes/project/-components/versions/excluded-notice";

async function render(lng: string, documents: ExcludedDocument[]) {
	const i18n = createInstance();
	await i18n.use(initReactI18next).init({
		lng,
		resources: { fr: { translation: fr }, en: { translation: en } },
		interpolation: { escapeValue: false },
	});
	return renderToStaticMarkup(
		createElement(
			I18nextProvider,
			{ i18n },
			createElement(ExcludedNotice, { documents }),
		),
	);
}

describe("ExcludedNotice", () => {
	it.each(["fr", "en"])(
		"%s : nomme ce qui n'est pas gardé, sans terme technique",
		async (lng) => {
			const html = await render(lng, [
				{ path: "books/b1/a.md", kind: "document", title: "Le dîner" },
				{
					path: "books/b1/manuscript.yaml",
					kind: "structure",
					title: "Tome 1",
				},
			]);
			expect(html).toContain('role="alert"');
			expect(html).toContain("<li>Le dîner</li>");
			expect(html).toContain("Tome 1");
			expect(html).not.toMatch(/git|books\/|\.md/i);
		},
	);

	it("ne dit rien si tout est gardé", async () => {
		expect(await render("fr", [])).toBe("");
	});
});
