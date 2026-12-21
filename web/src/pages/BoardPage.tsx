import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ApiError, api, errorMessage } from "../api.ts";
import { useCurrentUser } from "../auth.tsx";
import { CardModal } from "../components/CardModal.tsx";
import { FilterBar } from "../components/FilterBar.tsx";
import { ListColumn } from "../components/ListColumn.tsx";
import { tileColour } from "./BoardsPage.tsx";
import { findCard, moveCard, moveList } from "../lib/board.ts";
import { emptyFilter, isFiltering, matchesFilter } from "../lib/filter.ts";
import type { Activity, Board, Card, List, User } from "../types.ts";

export function BoardPage() {
  const boardId = useParams().boardId!; // always set: this page only renders at /boards/:boardId
  const navigate = useNavigate();
  const user = useCurrentUser();
  const [board, setBoard] = useState<Board | null>(null);
  const [lists, setLists] = useState<List[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState(emptyFilter);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [panel, setPanel] = useState<"members" | "activity" | null>(null);
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  // Where the dragged card started, so dropping it back in place makes no API call.
  const dragStart = useRef<{ listId: string; index: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<Board>(`/boards/${boardId}`);
      setBoard(data);
      setLists(data.lists);
    } catch (err) {
      const noAccess = err instanceof ApiError && (err.status === 404 || err.status === 403);
      setError(noAccess ? "This board doesn't exist or you don't have access to it." : errorMessage(err));
    }
  }, [boardId]);

  useEffect(() => {
    load();
  }, [load]);

  // Run an API call; if it fails, show the error and reload so the screen matches the server again.
  async function run(action: () => Promise<unknown>) {
    try {
      setError("");
      await action();
    } catch (err) {
      setError(errorMessage(err));
      load();
    }
  }

  // ---- Drag and drop -------------------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // a short move starts a drag; a click still opens the card
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }), // press-and-hold on phones, so scrolling still works
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragStart({ active }: DragStartEvent) {
    if (active.data.current?.type === "card") {
      const found = findCard(lists, String(active.id));
      if (!found) return;
      dragStart.current = { listId: found.list.id, index: found.index };
      setActiveCard(found.card);
    }
  }

  // While dragging a card over another list, move it there on screen so the list makes room.
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || active.data.current?.type !== "card") return;
    const from = findCard(lists, String(active.id));
    const overType = over.data.current?.type;
    const toListId: string | undefined = over.data.current?.listId;
    if (!from || !toListId || from.list.id === toListId) return;
    const toList = lists.find((l) => l.id === toListId);
    if (!toList) return;
    const overIndex = overType === "card" ? toList.cards.findIndex((c) => c.id === over.id) : toList.cards.length;
    setLists((ls) => moveCard(ls, String(active.id), toListId, overIndex));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveCard(null);
    const type = active.data.current?.type;
    if (!over) return load();

    if (type === "list") {
      const from = lists.findIndex((l) => `list:${l.id}` === active.id);
      const to = lists.findIndex((l) => `list:${l.id}` === over.id);
      if (from === -1 || to === -1 || from === to) return;
      setLists(moveList(lists, lists[from].id, to));
      run(() => api.patch(`/lists/${lists[from].id}`, { position: to }));
      return;
    }

    if (type === "card") {
      const cardId = String(active.id);
      const current = findCard(lists, cardId);
      if (!current) return;
      let index = current.index;
      if (over.data.current?.type === "card" && over.id !== active.id) {
        index = current.list.cards.findIndex((c) => c.id === over.id);
      }
      const next = moveCard(lists, cardId, current.list.id, index);
      setLists(next);
      const start = dragStart.current;
      if (start && start.listId === current.list.id && start.index === index) return; // dropped where it started
      run(async () => {
        await api.post(`/cards/${cardId}/move`, { listId: current.list.id, position: index });
      });
    }
  }

  // ---- Board actions -------------------------------------------------------------------------
  const addList = (title: string) =>
    run(async () => {
      const list = await api.post<List>(`/boards/${boardId}/lists`, { title });
      setLists((ls) => [...ls, list]);
    });
  const renameList = (id: string, title: string) => run(() => api.patch(`/lists/${id}`, { title }).then(load));
  const deleteList = (list: List) => {
    if (!confirm(`Delete list "${list.title}" and its ${list.cards.length} cards?`)) return;
    run(async () => {
      await api.delete(`/lists/${list.id}`);
      setLists((ls) => ls.filter((l) => l.id !== list.id));
    });
  };
  const addCard = (listId: string, title: string) =>
    run(async () => {
      const card = await api.post<Card>(`/lists/${listId}/cards`, { title });
      setLists((ls) => ls.map((l) => (l.id === listId ? { ...l, cards: [...l.cards, card] } : l)));
    });
  const renameBoard = (title: string) => run(() => api.patch(`/boards/${boardId}`, { title }).then(load));
  const archiveBoard = () =>
    run(async () => {
      await api.patch(`/boards/${boardId}`, { archived: true });
      navigate("/");
    });

  if (error && !board) return <p className="page-message">{error} <Link to="/">Back to boards</Link></p>;
  if (!board) return <p className="page-message">Loading board…</p>;

  const filtering = isFiltering(filter);

  return (
    <main className="board-page" style={{ background: `linear-gradient(160deg, ${tileColour(board.id)}, #0f172a 140%)` }}>
      <div className="board-bar">
        <BoardTitle title={board.title} onSave={renameBoard} />
        <div className="board-bar-actions">
          <button className="btn btn-ghost on-dark btn-small" onClick={() => setPanel(panel === "members" ? null : "members")}>
            👥 {board.members.length}
          </button>
          <button className="btn btn-ghost on-dark btn-small" onClick={() => setPanel(panel === "activity" ? null : "activity")}>
            Activity
          </button>
          {board.ownerId === user.id && (
            <button className="btn btn-ghost on-dark btn-small" onClick={archiveBoard}>
              Archive
            </button>
          )}
        </div>
      </div>
      <FilterBar filter={filter} setFilter={setFilter} labels={board.labels} members={board.members} />
      {filtering && <p className="filter-note">Showing matching cards. Drag and drop is paused while filtering.</p>}
      {error && <p className="error board-error" role="alert">{error}</p>}

      <div className="board-body">
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}>
          <SortableContext items={lists.map((l) => `list:${l.id}`)} strategy={horizontalListSortingStrategy}>
            <div className="lists">
              {lists.map((list) => (
                <ListColumn
                  key={list.id}
                  list={list}
                  cards={filtering ? list.cards.filter((c) => matchesFilter(c, filter)) : list.cards}
                  onOpenCard={setOpenCardId}
                  onAddCard={addCard}
                  onRename={renameList}
                  onDelete={deleteList}
                  dragDisabled={filtering}
                />
              ))}
              <AddList onAdd={addList} />
            </div>
          </SortableContext>
          <DragOverlay>{activeCard && <div className="card-tile overlay"><p className="card-title">{activeCard.title}</p></div>}</DragOverlay>
        </DndContext>

        {panel && (
          <aside className="side-panel">
            <button className="icon-btn close" onClick={() => setPanel(null)} aria-label="Close panel">✕</button>
            {panel === "members" ? <MembersPanel board={board} onChange={load} /> : <ActivityPanel boardId={boardId} />}
          </aside>
        )}
      </div>

      {openCardId && <CardModal cardId={openCardId} board={board} onClose={() => setOpenCardId(null)} onChanged={load} />}
    </main>
  );
}

function BoardTitle({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const [value, setValue] = useState(title);
  useEffect(() => setValue(title), [title]);
  return (
    <input
      className="board-title"
      value={value}
      maxLength={200}
      aria-label="Board title"
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => (value.trim() && value !== title ? onSave(value.trim()) : setValue(title))}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

/** The dashed "+ Add a list" column at the end of the board. */
function AddList({ onAdd }: { onAdd: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  if (!open)
    return (
      <button className="add-list-btn" onClick={() => setOpen(true)}>
        + Add a list
      </button>
    );
  return (
    <form
      className="list add-list"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onAdd(title.trim());
        setTitle("");
      }}
    >
      <input
        autoFocus
        placeholder="List title"
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        aria-label="New list title"
      />
      <div className="row">
        <button className="btn btn-primary btn-small">Add list</button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function MembersPanel({ board, onChange }: { board: Board; onChange: () => void }) {
  const user = useCurrentUser();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const isOwner = board.ownerId === user.id;

  async function invite(e: FormEvent) {
    e.preventDefault();
    try {
      setError("");
      await api.post(`/boards/${board.id}/members`, { email });
      setEmail("");
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  async function remove(member: User) {
    try {
      await api.delete(`/boards/${board.id}/members/${member.id}`);
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <h2>Members</h2>
      <ul className="member-list">
        {board.members.map((m) => (
          <li key={m.id}>
            <span>
              <strong>{m.name}</strong> {m.id === board.ownerId && <span className="muted">(owner)</span>}
              <br />
              <span className="muted">{m.email}</span>
            </span>
            {isOwner && m.id !== board.ownerId && (
              <button className="btn btn-small btn-ghost" onClick={() => remove(m)}>Remove</button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={invite} className="stack">
        <label>
          Invite by email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.com" />
        </label>
        <button className="btn btn-primary btn-small">Invite</button>
        {error && <p className="error">{error}</p>}
        <p className="muted small">They need an account first. Members can edit cards and be assigned to them.</p>
      </form>
    </>
  );
}

function ActivityPanel({ boardId }: { boardId: string }) {
  const [items, setItems] = useState<Activity[] | null>(null);
  useEffect(() => {
    api.get<Activity[]>(`/boards/${boardId}/activity`).then(setItems).catch(() => setItems([]));
  }, [boardId]);
  return (
    <>
      <h2>Activity</h2>
      {items === null ? <p className="muted">Loading…</p> : <ActivityList items={items} />}
    </>
  );
}

export function ActivityList({ items }: { items: Activity[] }) {
  if (!items.length) return <p className="muted">No activity yet.</p>;
  return (
    <ul className="activity">
      {items.map((a) => (
        <li key={a.id}>
          <strong>{a.user.name}</strong> {a.message}
          <time className="muted small" dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString()}</time>
        </li>
      ))}
    </ul>
  );
}
