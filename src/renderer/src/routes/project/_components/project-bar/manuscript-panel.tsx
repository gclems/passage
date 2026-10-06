import type { ManuscriptNode } from "@/routes/project/_hooks/use-books";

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
	return (
		<li>
			{node.title}
			{node.children && <NodeList nodes={node.children} />}
		</li>
	);
}

export { ManuscriptPanel };
