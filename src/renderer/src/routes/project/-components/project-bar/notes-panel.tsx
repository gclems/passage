import { cn } from "shanty-ui";

import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import type { Note } from "@/routes/project/-hooks/use-notes";
import { useActiveDocumentStore } from "@/stores/active-document";

function NotesPanel({ notes }: { notes: Note[] }) {
	return (
		<ul>
			{notes.map((note) => (
				<NoteItem key={note.filePath} note={note} />
			))}
		</ul>
	);
}

function NoteItem({ note }: { note: Note }) {
	const isActive = useActiveDocumentStore(
		(state) => state.activeDocument === note.filePath,
	);
	const setActiveDocument = useActiveDocumentStore(
		(state) => state.setActiveDocument,
	);

	return (
		<li>
			<button
				type="button"
				className={cn("text-left", isActive && "font-semibold")}
				onClick={() => setActiveDocument(note.filePath)}
			>
				{note.title}
				<UnsavedMark path={note.filePath} />
			</button>
		</li>
	);
}

export { NotesPanel };
