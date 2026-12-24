import { useEffect, useState } from "react";

import { MANUSCRIPT_FILE, NOTE_CATEGORY_FILE } from "@shared/project";
import { parse } from "yaml";

import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import {
	type ActiveDocument,
	useActiveDocument,
} from "@/routes/project/-hooks/use-active-document";
import { readString } from "@/routes/project/-hooks/use-project";
import { useProjectTreeStore } from "@/stores/project-tree";

type FsRoot = Awaited<ReturnType<Window["api"]["projectFs"]["readTree"]>>;

type Crumb = {
	/** Chemin de la partie depuis la racine du projet. */
	path: string;
	label: string;
};

// Fichiers YAML qui peuvent donner son titre à un dossier, par priorité.
const DIRECTORY_TITLE_FILES = [NOTE_CATEGORY_FILE, MANUSCRIPT_FILE];

/** Titre d'un dossier : la clé title du premier de ses fichiers qui en a une. */
async function readDirectoryTitle(dir: FsRoot): Promise<string> {
	for (const name of DIRECTORY_TITLE_FILES) {
		// L'arbre dit si le fichier existe : pas de lecture vouée à l'échec.
		const exists = dir.children.some(
			(child) => child.kind === "file" && child.name === name,
		);
		if (!exists) continue;
		try {
			// Le fichier peut être édité à la main : on vérifie la forme.
			const config: unknown = parse(
				await window.api.projectFs.readFile(`${dir.path}/${name}`),
			);
			const title = readString(config, "title");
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
	const [crumbs, setCrumbs] = useState<Crumb[]>([]);

	useEffect(() => {
		if (!tree || !activeDocument) {
			setCrumbs([]);
			return;
		}
		// Une lecture lente ne doit pas écraser le résultat d'une plus récente.
		let cancelled = false;

		readCrumbs(tree, activeDocument).then((crumbs) => {
			if (!cancelled) setCrumbs(crumbs);
		});

		return () => {
			cancelled = true;
		};
	}, [tree, activeDocument]);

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
