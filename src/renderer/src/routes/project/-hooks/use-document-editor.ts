import { useEffect } from "react";

import { docToMarkdown, markdownToDoc } from "@shared/markdown";
import { useEditor } from "@tiptap/react";
import { useTranslation } from "react-i18next";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { takeDiskVersion } from "@/routes/project/-hooks/save-documents";
import type { ActiveDocument } from "@/routes/project/-hooks/use-active-document";
import {
	adoptNode,
	isUnsaved,
	useIsUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";

/**
 * Éditeur TipTap du document actif. Recréé à chaque changement de document,
 * pour ne pas partager l'historique d'annulation entre deux fichiers. Le
 * contenu modifié est gardé dans useOpenDocumentsStore.
 */
export function useDocumentEditor(document: ActiveDocument | null) {
	const { t } = useTranslation();

	const editor = useEditor(
		{
			extensions: editorExtensions({
				placeholder: t("project.editor.placeholder"),
			}),
			content: document ? initialContent(document) : undefined,
			editable: document !== null,
			onUpdate: ({ editor }) => {
				if (!document) return;
				useOpenDocumentsStore
					.getState()
					.setDoc(document.path, editor.state.doc);
			},
			editorProps: {
				attributes: {
					class: [
						"flex-1 outline-none select-text",
						"hyphens-auto font-editor text-lg leading-[1.7]",
						"[font-variant-numeric:oldstyle-nums]",
					].join(" "),
				},
			},
		},
		[document?.path],
	);

	const path = document?.path;
	const isDirty = useIsUnsaved(path);

	useEffect(() => {
		// Au changement de document, useEditor a déjà détruit l'éditeur
		// précédent, encore reçu ici jusqu'au rendu suivant.
		if (editor.isDestroyed || path === undefined) return;
		const { documents, setDocument } = useOpenDocumentsStore.getState();
		const { doc } = editor.state;
		const previous = documents[path];
		setDocument(path, {
			doc,
			saved:
				previous && isUnsaved(previous)
					? adoptNode(previous.saved, editor.schema)
					: doc,
		});
	}, [editor, path]);

	// Le document est relu à chaque changement sur le disque, y compris après
	// notre propre enregistrement : on ne recharge que si le contenu diffère
	// et qu'aucune modification en cours ne serait écrasée. Ne dépend pas du
	// contenu enregistré : juste après une écriture, body est encore l'ancien.
	const body = document?.body;
	useEffect(() => {
		if (editor.isDestroyed || path === undefined || body === undefined) return;
		const { documents, setDocument } = useOpenDocumentsStore.getState();
		const current = documents[path];
		if (!current || isUnsaved(current)) return;
		const diskDoc = editor.schema.nodeFromJSON(markdownToDoc(body));
		// Comparé sous sa forme écrite : l'enregistrement retire par exemple une
		// espace en fin de paragraphe, à garder ici si on est en train d'écrire.
		const written = markdownToDoc(docToMarkdown(current.saved.toJSON()));
		if (diskDoc.eq(editor.schema.nodeFromJSON(written))) return;
		editor.commands.setContent(diskDoc.toJSON(), { emitUpdate: false });
		setDocument(path, { doc: editor.state.doc, saved: editor.state.doc });
	}, [editor, path, body]);

	// Contenu remplacé hors de l'éditeur : version du disque choisie à la suite
	// d'un conflit. Passe par l'historique, pour pouvoir annuler ce choix.
	useEffect(() => {
		if (path === undefined) return;
		return useOpenDocumentsStore.subscribe(({ documents }) => {
			const doc = documents[path]?.doc;
			if (!doc || editor.isDestroyed || doc.eq(editor.state.doc)) return;
			editor.commands.setContent(doc.toJSON(), { emitUpdate: false });
		});
	}, [editor, path]);

	function reset() {
		if (editor.isDestroyed || path === undefined) return;
		// Conflit laissé en suspens : le contenu de départ n'est plus sur le disque.
		if (useOpenDocumentsStore.getState().conflicts[path]) {
			takeDiskVersion(path);
			return;
		}
		const current = useOpenDocumentsStore.getState().documents[path];
		if (current) editor.commands.setContent(current.saved.toJSON());
	}

	return { editor, isDirty, reset };
}

/** Contenu de départ : les modifications non enregistrées, sinon le disque. */
function initialContent({ path, body }: ActiveDocument) {
	const current = useOpenDocumentsStore.getState().documents[path];
	return current && isUnsaved(current)
		? current.doc.toJSON()
		: markdownToDoc(body);
}
