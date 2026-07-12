import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Plus,
  Pencil,
  Trash2,
  CalendarDays,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listCalendarEvents, upsertCalendarEvent, deleteCalendarEvent } from "@/lib/api/calendar";

export const Route = createFileRoute("/_authenticated/calendar")({
  component: CalendarPage,
});

type CalendarEvent = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  event_date: string;
  event_type: string;
  completed: boolean;
  is_global?: boolean;
  created_at: string;
  updated_at: string;
};

const EVENT_TYPES = [
  "Exam",
  "Training",
  "Tournament",
  "Tournament Deadlines",
  "Personal",
  "Other",
] as const;

const EVENT_TYPE_COLORS: Record<string, string> = {
  Exam: "bg-blue-100 text-blue-700 border-blue-200",
  Training: "bg-emerald-100 text-emerald-700 border-emerald-200",
  Tournament: "bg-amber-100 text-amber-700 border-amber-200",
  "Tournament Deadlines": "bg-rose-100 text-rose-700 border-rose-200",
  Personal: "bg-violet-100 text-violet-700 border-violet-200",
  Other: "bg-gray-100 text-gray-700 border-gray-200",
};

function CalendarPage() {
  const { user } = useSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [deleteEvent, setDeleteEvent] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventType, setEventType] = useState("Exam");
  const [isGlobal, setIsGlobal] = useState(false);

  const { data: events = [], isLoading } = useQuery({
    enabled: !!user,
    queryKey: ["calendar-events", user?.userId],
    queryFn: async () => {
      const result = await listCalendarEvents();
      return result as CalendarEvent[];
    },
  });

  const upsertMutation = useMutation({
    mutationFn: async (payload: Partial<CalendarEvent>) => {
      const result = await upsertCalendarEvent({ data: payload });
      return result as CalendarEvent;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["calendar-events", user?.userId] });
      toast.success(editingEvent ? "Event updated" : "Event created");
      resetForm();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await deleteCalendarEvent({ data: { id } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["calendar-events", user?.userId] });
      toast.success("Event deleted");
      setDeleteEvent(null);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    },
  });

  const toggleComplete = (evt: CalendarEvent) => {
    upsertMutation.mutate({ completed: !evt.completed, id: evt.id });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!eventDate) {
      toast.error("Event date is required");
      return;
    }
    upsertMutation.mutate({
      id: editingEvent?.id,
      title: title.trim(),
      description: description.trim(),
      event_date: eventDate,
      event_type: eventType,
      completed: editingEvent?.completed,
      is_global: isGlobal,
    });
  };

  const openAdd = () => {
    setEditingEvent(null);
    resetForm();
    setOpen(true);
  };

  const openEdit = (evt: CalendarEvent) => {
    setEditingEvent(evt);
    setTitle(evt.title);
    setDescription(evt.description);
    setEventDate(evt.event_date);
    setEventType(evt.event_type);
    setIsGlobal(!!evt.is_global);
    setOpen(true);
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setEventDate("");
    setEventType("Exam");
    setIsGlobal(false);
    setEditingEvent(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your training schedule, exams, and deadlines.
          </p>
        </div>
        <Button
          className="hover:opacity-90"
          style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
          onClick={openAdd}
        >
          <Plus className="mr-2 h-4 w-4" /> Add Event
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
          <CalendarDays className="h-10 w-10 text-muted-foreground" />
          <h2 className="font-display text-xl font-bold text-primary">
            No events yet
          </h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            You don&apos;t have any calendar events. Add your first event to get started.
          </p>
          <Button
            className="bg-[var(--gold)] text-[var(--gold-foreground)] hover:opacity-90"
            onClick={openAdd}
          >
            <Plus className="mr-2 h-4 w-4" /> Add Event
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((evt) => {
            const badgeClass = EVENT_TYPE_COLORS[evt.event_type] ?? EVENT_TYPE_COLORS.Other;
            const canEditOrDelete = user?.role === "admin" || !evt.is_global;
            return (
              <div
                key={evt.id}
                className={`rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-lg ${
                  evt.completed ? "opacity-80" : ""
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex flex-1 gap-4">
                    <button
                      onClick={() => canEditOrDelete && toggleComplete(evt)}
                      disabled={!canEditOrDelete}
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center ${
                        !canEditOrDelete ? "cursor-not-allowed opacity-60" : ""
                      }`}
                      aria-label={evt.completed ? "Mark as incomplete" : "Mark as complete"}
                    >
                      {evt.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      ) : (
                        <Circle className="h-5 w-5 text-muted-foreground" />
                      )}
                    </button>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`font-display text-lg font-bold ${
                            evt.completed
                              ? "text-muted-foreground line-through"
                              : "text-primary"
                          }`}
                        >
                          {evt.title}
                        </h3>
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                        >
                          {evt.event_type}
                        </span>
                        {evt.is_global && (
                          <span
                            className="inline-block rounded-full border bg-violet-100 text-violet-700 border-violet-200 px-2.5 py-0.5 text-xs font-semibold"
                          >
                            Announcement / إعلان عام
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {format(new Date(evt.event_date), "EEEE, MMM d, yyyy")}
                      </p>
                      {evt.description && (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {evt.description}
                        </p>
                      )}
                    </div>
                  </div>
                  {canEditOrDelete && (
                    <div className="flex items-center gap-2 sm:ml-4">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(evt)}
                        aria-label="Edit event"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteEvent(evt)}
                        aria-label="Delete event"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingEvent ? "Edit Event" : "New Event"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Kata Exam"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes..."
                rows={3}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="event-date">Date</Label>
                <Input
                  id="event-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="event-type">Event Type</Label>
                <Select value={eventType} onValueChange={setEventType}>
                  <SelectTrigger id="event-type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {EVENT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {user?.role === "admin" && (
              <div className="flex items-center gap-2 py-2">
                <Checkbox
                  id="is-global"
                  checked={isGlobal}
                  onCheckedChange={(checked) => setIsGlobal(!!checked)}
                />
                <Label htmlFor="is-global" className="text-sm font-semibold cursor-pointer">
                  Global Event / إعلان عام للطلاب
                </Label>
              </div>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetForm();
                  setOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[var(--gold)] text-[var(--gold-foreground)] hover:opacity-90"
                disabled={upsertMutation.isPending}
              >
                {upsertMutation.isPending
                  ? "Saving..."
                  : editingEvent
                    ? "Save Changes"
                    : "Create Event"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteEvent} onOpenChange={(o) => !o && setDeleteEvent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Event</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete &quot;{deleteEvent?.title}&quot;? This action
            cannot be undone.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteEvent(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteEvent && deleteMutation.mutate(deleteEvent.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
