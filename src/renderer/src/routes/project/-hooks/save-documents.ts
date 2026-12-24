import {
	docToMarkdown,
	parseMarkdown,
	stringifyMarkdown,
} from "@shared/markdown";

import { isUnsaved, useOpenDocumentsStore } from "@/stores/open-documents";

// Un enregistrement à la fois : deux écritures croisées du même fichier
// pourraient y laisser la plus ancienne.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Enregistre tous les documents modifiés, ouverts dans l'éditeur ou non.
 * Renvoie les chemins de ceux qui n'ont pas pu l'être : ils restent modifiés.
 */
export function saveDocuments(): Promise<string[]> {
	const result = queue.then(async () => {
		const paths = Object.entries(useOpenDocumentsStore.getState().documents)
			.filter(([, document]) => isUnsaved(document))
			.map(([path]) => path);
		const failed = await Promise.all(
			paths.map(async (path) => {
				try {
					await saveDocument(path);
					return [];
				} catch (error) {
					console.error(error);
					return [path];
				}
			}),
		);
		return failed.flat();
	});
	queue = result;
	return result;
}

async function saveDocument(path: string): Promise<void> {
	// Front matter relu sur le disque : il a pu changer depuis l'ouverture.
	const { meta } = parseMarkdown(await window.api.projectFs.readFile(path));

	// Lu après l'attente, pour le contenu le plus récent. Absent si le projet
	// a été fermé entre-temps : ne surtout pas écrire dans le suivant.
	const document = useOpenDocumentsStore.getState().documents[path];
	if (!document) return;

	await window.api.projectFs.writeFile(
		path,
		stringifyMarkdown({ meta, body: docToMarkdown(document.doc.toJSON()) }),
	);
	// Une saisie pendant l'écriture laisse le document modifié.
	useOpenDocumentsStore.getState().setSaved(path, document.doc);
}
