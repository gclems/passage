import { cn } from "shanty-ui";

import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import type { ManuscriptNode } from "@/routes/project/-hooks/use-books";
import { useActiveDocumentStore } from "@/stores/active-document";

function ManuscriptPanel({ nodes }: { nodes: ManuscriptNode[] }) {
	return <NodeList nodes={nodes} />;
}

function NodeList({ nodes }: { nodes: ManuscriptNode[] }) {
	return (
		<ul>
			{nodes.map((node) => (
				<Node key={node.filePath} node={node} />
			))}
		</ul>
	);
}

function Node({ node }: { node: ManuscriptNode }) {
	const isActive = useActiveDocumentStore(
		(state) => state.activeDocument === node.filePath,
	);
	const setActiveDocument = useActiveDocumentStore(
		(state) => state.setActiveDocument,
	);

	return (
		<li>
			<button
				type="button"
				className={cn("text-left", isActive && "font-semibold")}
				onClick={() => setActiveDocument(node.filePath)}
			>
				{node.title}
				<UnsavedMark path={node.filePath} />
			</button>
			{node.children && <NodeList nodes={node.children} />}
		</li>
	);
}

export { ManuscriptPanel };
