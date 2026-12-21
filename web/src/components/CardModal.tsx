import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "../api.ts";
import { initials } from "../App.tsx";
import { useCurrentUser } from "../auth.tsx";
import { ActivityList } from "../pages/BoardPage.tsx";
import type { Board, CardDetail, Checklist as ChecklistData, Comment as CommentData, User } from "../types.ts";

/** Runs an API call, then refreshes the card and the board. */
type Change = (action: () => Promise<unknown>) => Promise<void>;

interface Props {
  cardId: string;
  board: Board;
  onClose: () => void;
  onChanged: () => void;
}

/** The card details dialog: title, description, labels, assignees, due date, checklists, comments and history. */
export function CardModal({ cardId, board, onClose, onChanged }: Props) {
  const user = useCurrentUser();
  const [card, setCard] = useState<CardDetail | null>(null);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  const load = useCallback(
    () => api.get<CardDetail>(`/cards/${cardId}`).then(setCard).catch((err) => setError(errorMessage(err))),
    [cardId],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Open as a real modal dialog (focus is trapped, Escape closes it).
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // Every change: call the API, then refresh this card and the board behind it.
  const change: Change = async (action) => {
    try {
      setError("");
      await action();
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <dialog ref={dialogRef} className="card-modal" onClose={onClose} onClick={(e) => e.target === dialogRef.current && onClose()}>
      {!card ? (
        <p className="muted">{error || "Loading…"}</p>
      ) : (
        <CardDetails card={card} board={board} user={user} change={change} error={error} onClose={onClose} />
      )}
    </dialog>
  );
}

interface DetailsProps {
  card: CardDetail;
  board: Board;
  user: User;
  change: Change;
  error: string;
  onClose: () => void;
}

function CardDetails({ card, board, user, change, error, onClose }: DetailsProps) {
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [editingDescription, setEditingDescription] = useState(false);
  const [comment, setComment] = useState("");
  const [newChecklist, setNewChecklist] = useState("");
  const [tab, setTab] = useState("comments");

  const hasLabel = (id: string) => card.labels.some((l) => l.id === id);
  const isAssigned = (id: string) => card.assignees.some((a) => a.id === id);

  const deleteCard = () => {
    if (!confirm(`Delete "${card.title}"?`)) return;
    change(async () => {
      await api.delete(`/cards/${card.id}`);
      onClose();
    });
  };

  return (
    <div className="card-details">
      <header className="card-details-head">
        <input
          className="card-details-title"
          value={title}
          maxLength={200}
          aria-label="Card title"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => (title.trim() && title !== card.title ? change(() => api.patch(`/cards/${card.id}`, { title: title.trim() })) : setTitle(card.title))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
      </header>
      <p className="muted small">in list <strong>{card.list.title}</strong></p>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="card-details-grid">
        <div className="card-main">
          <section>
            <h3>Description</h3>
            {editingDescription ? (
              <>
                <textarea rows={5} value={description} maxLength={10000} onChange={(e) => setDescription(e.target.value)} autoFocus />
                <div className="row">
                  <button
                    className="btn btn-primary btn-small"
                    onClick={() => change(() => api.patch(`/cards/${card.id}`, { description })).then(() => setEditingDescription(false))}
                  >
                    Save
                  </button>
                  <button className="btn btn-ghost btn-small" onClick={() => { setDescription(card.description); setEditingDescription(false); }}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <button className="description" onClick={() => setEditingDescription(true)}>
                {card.description || <span className="muted">Add a more detailed description…</span>}
              </button>
            )}
          </section>

          {card.checklists.map((cl) => (
            <Checklist key={cl.id} checklist={cl} change={change} />
          ))}

          <section>
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === "comments"} className={tab === "comments" ? "active" : ""} onClick={() => setTab("comments")}>
                Comments ({card.comments.length})
              </button>
              <button role="tab" aria-selected={tab === "activity"} className={tab === "activity" ? "active" : ""} onClick={() => setTab("activity")}>
                History
              </button>
            </div>
            {tab === "comments" ? (
              <>
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!comment.trim()) return;
                    change(() => api.post(`/cards/${card.id}/comments`, { body: comment })).then(() => setComment(""));
                  }}
                >
                  <textarea rows={2} placeholder="Write a comment…" value={comment} maxLength={5000} onChange={(e) => setComment(e.target.value)} aria-label="New comment" />
                  {comment && <button className="btn btn-primary btn-small">Save comment</button>}
                </form>
                <ul className="comments">
                  {[...card.comments].reverse().map((c) => (
                    <Comment key={c.id} comment={c} mine={c.author.id === user.id} change={change} />
                  ))}
                </ul>
              </>
            ) : (
              <ActivityList items={card.activity} />
            )}
          </section>
        </div>

        <aside className="card-side">
          <section>
            <h3>Members</h3>
            <div className="chips">
              {board.members.map((m) => (
                <button
                  key={m.id}
                  className={`chip${isAssigned(m.id) ? " on" : ""}`}
                  aria-pressed={isAssigned(m.id)}
                  onClick={() => change(() => (isAssigned(m.id) ? api.delete(`/cards/${card.id}/assignees/${m.id}`) : api.put(`/cards/${card.id}/assignees/${m.id}`)))}
                >
                  <span className="avatar avatar-small">{initials(m.name)}</span> {m.name}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3>Labels</h3>
            <div className="chips">
              {board.labels.map((l) => (
                <button
                  key={l.id}
                  className={`label label-${l.color} label-toggle${hasLabel(l.id) ? " on" : ""}`}
                  aria-pressed={hasLabel(l.id)}
                  onClick={() => change(() => (hasLabel(l.id) ? api.delete(`/cards/${card.id}/labels/${l.id}`) : api.put(`/cards/${card.id}/labels/${l.id}`)))}
                >
                  {hasLabel(l.id) ? "✓ " : ""}
                  {l.name || l.color}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3>Due date</h3>
            <input
              type="date"
              value={card.dueDate ? card.dueDate.slice(0, 10) : ""}
              onChange={(e) => change(() => api.patch(`/cards/${card.id}`, { dueDate: e.target.value || null }))}
              aria-label="Due date"
            />
          </section>

          <section>
            <h3>Checklist</h3>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newChecklist.trim()) return;
                change(() => api.post(`/cards/${card.id}/checklists`, { title: newChecklist })).then(() => setNewChecklist(""));
              }}
            >
              <input placeholder="Checklist title" value={newChecklist} maxLength={200} onChange={(e) => setNewChecklist(e.target.value)} aria-label="New checklist title" />
              <button className="btn btn-small">Add</button>
            </form>
          </section>

          <button className="btn btn-danger btn-small" onClick={deleteCard}>Delete card</button>
        </aside>
      </div>
    </div>
  );
}

function Checklist({ checklist, change }: { checklist: ChecklistData; change: Change }) {
  const [text, setText] = useState("");
  const done = checklist.items.filter((i) => i.done).length;
  const pct = checklist.items.length ? Math.round((done / checklist.items.length) * 100) : 0;

  return (
    <section className="checklist">
      <div className="row space-between">
        <h3>☑ {checklist.title}</h3>
        <button className="btn btn-ghost btn-small" onClick={() => change(() => api.delete(`/checklists/${checklist.id}`))}>Delete</button>
      </div>
      <div className="progress" aria-label={`${pct}% complete`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ul>
        {checklist.items.map((item) => (
          <li key={item.id} className="checklist-item">
            <label className={item.done ? "done" : ""}>
              <input type="checkbox" checked={item.done} onChange={() => change(() => api.patch(`/checklist-items/${item.id}`, { done: !item.done }))} />
              {item.text}
            </label>
            <button className="icon-btn" aria-label={`Delete ${item.text}`} onClick={() => change(() => api.delete(`/checklist-items/${item.id}`))}>✕</button>
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          change(() => api.post(`/checklists/${checklist.id}/items`, { text })).then(() => setText(""));
        }}
      >
        <input placeholder="Add an item" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} aria-label="New checklist item" />
        <button className="btn btn-small">Add</button>
      </form>
    </section>
  );
}

function Comment({ comment, mine, change }: { comment: CommentData; mine: boolean; change: Change }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(comment.body);
  return (
    <li className="comment">
      <span className="avatar avatar-small">{initials(comment.author.name)}</span>
      <div>
        <strong>{comment.author.name}</strong> <time className="muted small">{new Date(comment.createdAt).toLocaleString()}</time>
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); change(() => api.patch(`/comments/${comment.id}`, { body })).then(() => setEditing(false)); }}>
            <textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Edit comment" />
            <button className="btn btn-primary btn-small">Save</button>
          </form>
        ) : (
          <p className="comment-body">{comment.body}</p>
        )}
        {mine && !editing && (
          <div className="row">
            <button className="link-btn" onClick={() => setEditing(true)}>Edit</button>
            <button className="link-btn" onClick={() => change(() => api.delete(`/comments/${comment.id}`))}>Delete</button>
          </div>
        )}
      </div>
    </li>
  );
}
