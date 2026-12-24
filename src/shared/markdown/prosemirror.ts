/**
 * Document ProseMirror au format JSON (compatible avec JSONContent de
 * TipTap), sans dépendre de TipTap : ce code tourne aussi dans le main.
 */
export interface PmNode {
	type: string;
	attrs?: Record<string, unknown>;
	content?: PmNode[];
	marks?: PmMark[];
	text?: string;
}

export interface PmMark {
	type: string;
	attrs?: Record<string, unknown>;
}
