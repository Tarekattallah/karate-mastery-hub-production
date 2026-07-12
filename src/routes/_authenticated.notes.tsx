import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/use-session";
import { toast } from "sonner";
import { listNotes, createNote, updateNote, deleteNote } from "@/lib/api/notes";

export const Route = createFileRoute("/_authenticated/notes")({
  component: NotesPage,
});

type StudentNote = {
  content: string;
  created_at: string;
  id: string;
  title: string;
  updated_at: string;
  user_id: string;
};

function NotesPage() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<StudentNote | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const { data: notes = [], isLoading } = useQuery({
    enabled: !!user,
    queryKey: ["student-notes", user?.userId],
    queryFn: async () => {
      const result = await listNotes();
      return result as StudentNote[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (newNote: { title: string; content: string }) => {
      const result = await createNote({ data: newNote });
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-notes", user?.userId] });
      toast.success("Note created");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create note");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<StudentNote> }) => {
      const result = await updateNote({ data: { id, ...updates } });
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-notes", user?.userId] });
      toast.success("Note updated");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update note");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await deleteNote({ data: { id } });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-notes", user?.userId] });
      toast.success("Note deleted");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete note");
    },
  });

  const openAddDialog = () => {
    setEditingNote(null);
    setTitle("");
    setContent("");
    setIsDialogOpen(true);
  };

  const openEditDialog = (note: StudentNote) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setIsDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle) {
      toast.error("Title is required");
      return;
    }
    if (editingNote) {
      updateMutation.mutate({
        id: editingNote.id,
        updates: {
          title: trimmedTitle,
          content: trimmedContent,
        },
      });
    } else {
      createMutation.mutate({
        title: trimmedTitle,
        content: trimmedContent,
      });
    }
    setIsDialogOpen(false);
  };

  const handleDelete = () => {
    if (deleteTargetId) {
      deleteMutation.mutate(deleteTargetId);
      setDeleteTargetId(null);
    }
  };

  const isSubmitting =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">
            My Notes
          </h1>
          <p className="mt-2 text-muted-foreground">
            Capture ideas, training insights, and reminders.
          </p>
        </div>
        <Button
          onClick={openAddDialog}
          className="hover:opacity-90"
          style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
        >
          <Plus className="mr-2 h-4 w-4" /> New Note
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card p-12 text-center shadow-[var(--shadow-soft)]">
          <StickyNote className="mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="font-display text-xl font-bold text-primary">
            No notes yet
          </h3>
          <p className="mt-2 max-w-sm text-muted-foreground">
            Start capturing your thoughts and training notes. They will appear
            here.
          </p>
            <Button
              onClick={openAddDialog}
              className="mt-6 hover:opacity-90"
              style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
            >
            <Plus className="mr-2 h-4 w-4" /> Create First Note
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {notes.map((note) => (
            <div
              key={note.id}
              className="group flex flex-col rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-primary line-clamp-1">
                  {note.title}
                </h3>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    onClick={() => openEditDialog(note)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <AlertDialog
                    open={deleteTargetId === note.id}
                    onOpenChange={(open) =>
                      !open && setDeleteTargetId(null)
                    }
                  >
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full text-destructive hover:text-destructive"
                        onClick={() => setDeleteTargetId(note.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete note?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This action cannot be undone. This will permanently
                          delete your note.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleDelete}
                          disabled={deleteMutation.isPending}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
              <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted-foreground">
                {note.content || "No content"}
              </p>
              <span className="mt-4 text-xs text-muted-foreground">
                {new Date(note.updated_at).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsDialogOpen(false);
            setEditingNote(null);
            setTitle("");
            setContent("");
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">
              {editingNote ? "Edit Note" : "New Note"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="note-title">Title</Label>
              <Input
                id="note-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Training insights"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="note-content">Content</Label>
              <Textarea
                id="note-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your note..."
                rows={6}
                className="resize-none"
              />
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="hover:opacity-90"
                style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
              >
                {editingNote ? "Save Changes" : "Create Note"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
