import { useCallback, useEffect, useRef, useState } from "react";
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
} from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { CardModal } from "../components/CardModal.jsx";
import { FilterBar } from "../components/FilterBar.jsx";
import { ListColumn } from "../components/ListColumn.jsx";
import { findCard, moveCard, moveList } from "../lib/board.js";
import { emptyFilter, isFiltering, matchesFilter } from "../lib/filter.js";

export function BoardPage() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [board, setBoard] = useState(null);
  const [lists, setLists] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState(emptyFilter);
  const [openCardId, setOpenCardId] = useState(null);
  const [panel, setPanel] = useState(null); // "members" | "activity" | null
  const [activeCard, setActiveCard] = useState(null);
  const dragStart = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get(`/boards/${boardId}`);
      setBoard(data);
      setLists(data.lists);
    } catch (err) {
      setError(err.status === 404 || err.status === 403 ? "This board doesn't exist or you don't have access to it." : err.message);
    }
  }, [boardId]);

  useEffect(() => {
    load();
  }, [load]);

  // Run an API call; if it fails, show the error and reload so the screen matches the server again.
  async function run(action) {
    try {
      setError("");
      await action();
    } catch (err) {
      setError(err.message);
      load();
    }
  }

  // ---- Drag and drop -------------------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // a short move starts a drag; a click still opens the card
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }), // press-and-hold on phones, so scrolling still works
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragStart({ active }) {
    if (active.data.current?.type === "card") {
      const found = findCard(lists, active.id);
      dragStart.current = { listId: found.list.id, index: found.index };
      setActiveCard(found.card);
    }
  }

  // While dragging a card over another list, move it there on screen so the list makes room.
  function onDragOver({ active, over }) {
    if (!over || active.data.current?.type !== "card") return;
    const from = findCard(lists, active.id);
    const overType = over.data.current?.type;
    const toListId = overType === "list" ? over.data.current.listId : over.data.current?.listId;
    if (!from || !toListId || from.list.id === toListId) return;
    const toList = lists.find((l) => l.id === toListId);
    const overIndex = overType === "card" ? toList.cards.findIndex((c) => c.id === over.id) : toList.cards.length;
    setLists((ls) => moveCard(ls, active.id, toListId, overIndex));
  }

  function onDragEnd({ active, over }) {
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
      const current = findCard(lists, active.id);
      let index = current.index;
      if (over.data.current?.type === "card" && over.id !== active.id) {
        index = current.list.cards.findIndex((c) => c.id === over.id);
      }
      const next = moveCard(lists, active.id, current.list.id, index);
      setLists(next);
      const start = dragStart.current;
      if (start && start.listId === current.list.id && start.index === index) return; // dropped where it started
      run(async () => {
        await api.post(`/cards/${active.id}/move`, { listId: current.list.id, position: index });
      });
    }
  }

  // ---- Board actions -------------------------------------------------------------------------
  const addList = (title) =>
    run(async () => {
      const list = await api.post(`/boards/${boardId}/lists`, { title });
      setLists((ls) => [...ls, list]);
    });
  const renameList = (id, title) => run(() => api.patch(`/lists/${id}`, { title }).then(load));
  const deleteList = (list) => {
    if (!confirm(`Delete list "${list.title}" and its ${list.cards.length} cards?`)) return;
    run(async () => {
      await api.delete(`/lists/${list.id}`);
      setLists((ls) => ls.filter((l) => l.id !== list.id));
    });
  };
  const addCard = (listId, title) =>
    run(async () => {
      const card = await api.post(`/lists/${listId}/cards`, { title });
      setLists((ls) => ls.map((l) => (l.id === listId ? { ...l, cards: [...l.cards, card] } : l)));
    });
  const renameBoard = (title) => run(() => api.patch(`/boards/${boardId}`, { title }).then(load));
  const archiveBoard = () =>
    run(async () => {
      await api.patch(`/boards/${boardId}`, { archived: true });
      navigate("/");
    });

  if (error && !board) return <p className="page-message">{error} <Link to="/">Back to boards</Link></p>;
  if (!board) return <p className="page-message">Loading board…</p>;

  const filtering = isFiltering(filter);

  return (
    <main className="board-page">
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

function BoardTitle({ title, onSave }) {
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

function AddList({ onAdd }) {
  const [title, setTitle] = useState("");
  return (
    <form
      className="list add-list"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onAdd(title.trim());
        setTitle("");
      }}
    >
      <input placeholder="+ Add another list" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} aria-label="New list title" />
      {title && <button className="btn btn-primary btn-small">Add list</button>}
    </form>
  );
}

function MembersPanel({ board, onChange }) {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const isOwner = board.ownerId === user.id;

  async function invite(e) {
    e.preventDefault();
    try {
      setError("");
      await api.post(`/boards/${board.id}/members`, { email });
      setEmail("");
      onChange();
    } catch (err) {
      setError(err.message);
    }
  }
  async function remove(member) {
    try {
      await api.delete(`/boards/${board.id}/members/${member.id}`);
      onChange();
    } catch (err) {
      setError(err.message);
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

function ActivityPanel({ boardId }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    api.get(`/boards/${boardId}/activity`).then(setItems).catch(() => setItems([]));
  }, [boardId]);
  return (
    <>
      <h2>Activity</h2>
      {items === null ? <p className="muted">Loading…</p> : <ActivityList items={items} />}
    </>
  );
}

export function ActivityList({ items }) {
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
