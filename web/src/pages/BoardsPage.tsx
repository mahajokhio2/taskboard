import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../api.ts";
import type { BoardSummary } from "../types.ts";

export function BoardsPage() {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  async function load() {
    try {
      setBoards(await api.get<BoardSummary[]>(`/boards${showArchived ? "?archived=true" : ""}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  useEffect(() => {
    load();
  }, [showArchived]); // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await api.post("/boards", { title });
      setTitle("");
      setShowArchived(false);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function act(board: BoardSummary, action: "archive" | "restore" | "delete") {
    if (action === "delete" && !confirm(`Delete "${board.title}" and everything on it? This can't be undone.`)) return;
    try {
      if (action === "delete") await api.delete(`/boards/${board.id}`);
      else await api.patch(`/boards/${board.id}`, { archived: action === "archive" });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <main className="page">
      <div className="page-head">
        <h1>{showArchived ? "Archived boards" : "Your boards"}</h1>
        <button className="btn btn-ghost" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? "Show active boards" : "Show archived"}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {!showArchived && (
        <form className="inline-form" onSubmit={create}>
          <input placeholder="New board title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} aria-label="New board title" />
          <button className="btn btn-primary">Create board</button>
        </form>
      )}

      {boards === null ? (
        <p className="muted">Loading…</p>
      ) : boards.length === 0 ? (
        <div className="empty">
          {showArchived ? (
            <p>No archived boards.</p>
          ) : (
            <>
              <h2>Welcome! Create your first board</h2>
              <p>A board holds lists (like “To do”, “Doing”, “Done”), and lists hold cards. Type a title above to start.</p>
            </>
          )}
        </div>
      ) : (
        <ul className="board-grid">
          {boards.map((b) => (
            <li key={b.id} className="board-tile">
              <Link to={`/boards/${b.id}`} className="board-tile-link">
                <span className="board-tile-title">{b.title}</span>
                <span className="board-tile-meta">{b.listCount} lists</span>
              </Link>
              <div className="board-tile-actions">
                {b.archived ? (
                  <>
                    <button className="btn btn-small" onClick={() => act(b, "restore")}>Restore</button>
                    <button className="btn btn-small btn-danger" onClick={() => act(b, "delete")}>Delete</button>
                  </>
                ) : (
                  <button className="btn btn-small" onClick={() => act(b, "archive")}>Archive</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
