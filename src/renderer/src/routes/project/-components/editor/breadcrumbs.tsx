import { useCallback } from "react";

import { MANUSCRIPT_FILE, NOTE_CATEGORY_FILE } from "@shared/project";
import {
	parseConfigTitle,
	parseNoteCategoryTitle,
} from "@shared/project-config";

import { useAsyncValue } from "@/hooks/use-async-value";
import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import {
	type ActiveDocument,
	useActiveDocument,
} from "@/routes/project/-hooks/use-active-document";
import { useProjectTreeStore } from "@/stores/project-tree";

type FsRoot = Awaited<ReturnType<Window["api"]["projectFs"]["readTree"]>>;

type Crumb = {
	/** Chemin de la partie depuis la racine du projet. */
	path: string;
	label: string;
};

// Fichiers YAML qui peuvent donner son titre à un dossier, par priorité.
const DIRECTORY_TITLE_FILES = [
	{ name: NOTE_CATEGORY_FILE, parseTitle: parseNoteCategoryTitle },
	{ name: MANUSCRIPT_FILE, parseTitle: parseConfigTitle },
];

/** Titre d'un dossier : celui du premier de ses fichiers qui en a un. */
async function readDirectoryTitle(dir: FsRoot): Promise<string> {
	for (const { name, parseTitle } of DIRECTORY_TITLE_FILES) {
		// L'arbre dit si le fichier existe : pas de lecture vouée à l'échec.
		const exists = dir.children.some(
			(child) => child.kind === "file" && child.name === name,
		);
		if (!exists) continue;
		try {
			const title = parseTitle(
				await window.api.projectFs.readFile(`${dir.path}/${name}`),
			);
			if (title) return title;
		} catch {
			// Fichier illisible : on passe au suivant.
		}
	}
	return "";
}

/**
 * Libellés du chemin du document : title du config.yaml ou du manuscript.yaml
 * pour un dossier, title du front matter pour le fichier .md, sinon le nom brut.
 * Sans le premier dossier du chemin.
 */
async function readCrumbs(
	tree: FsRoot,
	document: ActiveDocument,
): Promise<Crumb[]> {
	const parts = document.path.split("/");
	const fileName = parts.pop() ?? "";

	// Dossiers du chemin, retrouvés dans l'arbre (undefined s'il est périmé).
	const dirs: (FsRoot | undefined)[] = [];
	let dir: FsRoot | undefined = tree;
	for (const part of parts) {
		const node = dir?.children.find(
			(child) => child.kind === "directory" && child.name === part,
		);
		dir = node?.kind === "directory" ? node : undefined;
		dirs.push(dir);
	}

	const dirTitles = await Promise.all(
		dirs.map((dir) => (dir ? readDirectoryTitle(dir) : "")),
	);

	const title = document.meta.get("title");
	const crumbs = [
		...parts.map((part, index) => ({
			path: parts.slice(0, index + 1).join("/"),
			label: dirTitles[index] || part,
		})),
		{
			path: document.path,
			label: typeof title === "string" && title !== "" ? title : fileName,
		},
	];
	// Le premier dossier (books/ ou notes/) n'apporte rien : on le masque.
	return crumbs.slice(1);
}

function Breadcrumbs() {
	const tree = useProjectTreeStore((state) => state.tree);
	const activeDocument = useActiveDocument();

	const load = useCallback(
		() => (tree && activeDocument ? readCrumbs(tree, activeDocument) : []),
		[tree, activeDocument],
	);
	const crumbs = useAsyncValue<Crumb[]>(load, []);

	return (
		<div className="text-xs">
			{crumbs.map((crumb, index) => (
				<span key={crumb.path}>
					{crumb.label}
					<UnsavedMark path={crumb.path} />
					{index < crumbs.length - 1 && " > "}
				</span>
			))}
		</div>
	);
}

export { Breadcrumbs };
