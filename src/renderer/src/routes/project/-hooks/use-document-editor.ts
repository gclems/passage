import { useEffect } from "react";

import { isFrench } from "@shared/language";
import { markdownToDoc } from "@shared/markdown";
import { useEditor } from "@tiptap/react";
import { useTranslation } from "react-i18next";

import { countSelection } from "@/routes/project/-components/editor/count-node";
import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	checkExternalChanges,
	takeDiskVersion,
} from "@/routes/project/-hooks/save-documents";
import type { ActiveDocument } from "@/routes/project/-hooks/use-active-document";
import { useEditorSelectionStore } from "@/stores/editor-selection";
import {
	adoptNode,
	attachDocument,
	useIsChangedSinceOpening,
	useOpenDocumentsStore,
} from "@/stores/open-documents";
import { useSelectionCountStore } from "@/stores/selection-count";
import { useTextSettingsStore } from "@/stores/text-settings";
import { useTypewriterStore } from "@/stores/typewriter";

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
				isTypographyEnabled,
				isTypewriterEnabled: () => useTypewriterStore.getState().enabled,
			}),
			content: document ? initialContent(document) : undefined,
			editable: document !== null,
			onUpdate: ({ editor }) => {
				if (!document) return;
				useOpenDocumentsStore
					.getState()
					.setDoc(document.path, editor.state.doc);
			},
			onTransaction: ({ editor }) => {
				useSelectionCountStore
					.getState()
					.setSelectionCount(countSelection(editor.state.selection));
				const { from, to } = editor.state.selection;
				useEditorSelectionStore.setState({ from, to });
			},
			editorProps: {
				attributes: {
					class: [
						"flex-1 outline-none select-text",
						// Défilement « machine à écrire » (use-caret-scroll.ts).
						"pb-[var(--typewriter-space,0px)]",
						// En pixels : ne suit pas la taille de l'interface.
						"hyphens-auto font-editor text-[16px] leading-[1.7]",
						"[font-variant-numeric:oldstyle-nums]",
					].join(" "),
				},
			},
		},
		[document?.path],
	);

	const path = document?.path;
	const canReset = useIsChangedSinceOpening(path);

	useEffect(() => {
		// Au changement de document, useEditor a déjà détruit l'éditeur
		// précédent, encore reçu ici jusqu'au rendu suivant.
		if (editor.isDestroyed || path === undefined) return;
		const doc = attachDocument(path, editor.state.doc);
		if (!doc.eq(editor.state.doc)) {
			// Hors historique : c'est le contenu de départ de cet éditeur.
			editor
				.chain()
				.setMeta("addToHistory", false)
				.setContent(doc.toJSON(), { emitUpdate: false })
				.run();
		}
		// Le fichier a pu changer sans qu'on le sache depuis sa lecture.
		checkExternalChanges();
	}, [editor, path]);

	// Un autre document s'ouvre sans sélection.
	// biome-ignore lint/correctness/useExhaustiveDependencies: à chaque document
	useEffect(
		() => () => {
			useSelectionCountStore.getState().setSelectionCount(null);
			useEditorSelectionStore.setState({ from: 0, to: 0 });
		},
		[path],
	);

	// Contenu remplacé hors de l'éditeur : changement extérieur rechargé, conflit
	// tranché, brouillon restauré. Passe par l'historique, pour pouvoir annuler ce choix.
	useEffect(() => {
		if (path === undefined) return;
		return useOpenDocumentsStore.subscribe(({ documents }) => {
			const current = documents[path]?.doc;
			if (!current || editor.isDestroyed) return;
			const doc = adoptNode(current, editor.schema);
			if (doc.eq(editor.state.doc)) return;
			editor.commands.setContent(doc.toJSON(), { emitUpdate: false });
		});
	}, [editor, path]);

	/** Revient au texte d'ouverture, enregistré ensuite comme une saisie. */
	function reset() {
		if (editor.isDestroyed || path === undefined) return;
		const { documents, conflicts } = useOpenDocumentsStore.getState();
		const current = documents[path];
		if (!current) return;
		// Conflit en suspens et plus rien à garder de notre côté : comme tout
		// document non modifié, celui-ci suit le disque.
		if (conflicts[path] && current.opened.eq(current.saved)) {
			takeDiskVersion(path);
			return;
		}
		editor.commands.setContent(current.opened.toJSON());
	}

	return { editor, canReset, reset };
}

function isTypographyEnabled(): boolean {
	const { language, typography } = useTextSettingsStore.getState();
	return typography && language !== null && isFrench(language);
}

/**
 * Contenu de départ. Un document déjà ouvert reprend celui du store, tenu à
 * jour : body a pu être lu juste avant la fin d'un enregistrement.
 */
function initialContent({ path, body }: ActiveDocument) {
	const current = useOpenDocumentsStore.getState().documents[path];
	return current ? current.doc.toJSON() : markdownToDoc(body);
}
