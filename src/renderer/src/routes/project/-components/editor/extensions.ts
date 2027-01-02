import type { Extensions } from "@tiptap/core";
import Blockquote from "@tiptap/extension-blockquote";
import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import HardBreak from "@tiptap/extension-hard-break";
import Italic from "@tiptap/extension-italic";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { Placeholder, UndoRedo } from "@tiptap/extensions";

import { SceneBreak } from "@/routes/project/-components/editor/scene-break";
import { SearchHighlight } from "@/routes/project/-components/editor/search-highlight";
import { SentenceHighlight } from "@/routes/project/-components/editor/sentence-highlight";
import { TypewriterScroll } from "@/routes/project/-components/editor/typewriter-scroll";
import { Typography } from "@/routes/project/-components/editor/typography";

/**
 * Schéma de l'éditeur : strictement ce que le Markdown de Passage représente
 * (SPEC §6.1), chaque nœud ou mark ayant son équivalent dans
 * @shared/markdown. Pas de StarterKit, qui ajoute titres, listes, liens…
 */
export function editorExtensions({
	placeholder,
	isTypographyEnabled = () => false,
	isTypewriterEnabled = () => false,
}: {
	placeholder: string;
	/** Lu à chaque frappe : le réglage et la langue du texte peuvent changer. */
	isTypographyEnabled?: () => boolean;
	/** Lu à chaque défilement, pour la même raison. */
	isTypewriterEnabled?: () => boolean;
}): Extensions {
	return [
		Document,
		Paragraph,
		Text,
		Bold,
		Italic,
		HardBreak,
		SceneBreak,
		Blockquote,
		UndoRedo,
		SentenceHighlight,
		SearchHighlight,
		TypewriterScroll.configure({ isEnabled: isTypewriterEnabled }),
		Typography.configure({ isEnabled: isTypographyEnabled }),
		Placeholder.configure({ placeholder }),
	];
}
