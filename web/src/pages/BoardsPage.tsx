import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, errorMessage } from "../api.ts";
import type { BoardSummary } from "../types.ts";

// Each board gets a colour picked from its id, so the same board always has the same colour.
const TILE_COLOURS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#0d9488", "#16a34a", "#0891b2", "#9333ea"];
export function tileColour(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TILE_COLOURS[hash % TILE_COLOURS.length];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function BoardsPage() {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState("");
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").trim().toLowerCase();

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

  async function create(title: string) {
    try {
      await api.post("/boards", { title });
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

  const shown = boards?.filter((b) => b.title.toLowerCase().includes(query)) ?? null;

  return (
    <main className="page">
      <div className="page-head">
        <h1>{showArchived ? "Archived boards" : "Your boards"}</h1>
        <select
          className="view-select"
          aria-label="Which boards to show"
          value={showArchived ? "archived" : "active"}
          onChange={(e) => setShowArchived(e.target.value === "archived")}
        >
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {query && <p className="muted">Showing boards matching “{params.get("q")}”.</p>}

      {shown === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <ul className="board-grid">
          {shown.map((b) => (
            <BoardTile key={b.id} board={b} onAction={(action) => act(b, action)} />
          ))}
          {!showArchived && <NewBoardTile onCreate={create} />}
          {showArchived && shown.length === 0 && <li className="empty">No archived boards.</li>}
        </ul>
      )}
    </main>
  );
}

function BoardTile({ board, onAction }: { board: BoardSummary; onAction: (action: "archive" | "restore" | "delete") => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <li className="board-tile" style={{ background: tileColour(board.id) }}>
      <Link to={`/boards/${board.id}`} className="board-tile-link">
        <span className="board-tile-title">{board.title}</span>
        <span className="board-tile-meta">
          {plural(board.listCount, "list")} · {plural(board.cardCount, "card")}
        </span>
      </Link>
      <button
        className="tile-menu-btn"
        aria-label={`Options for ${board.title}`}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        ⋯
      </button>
      {menuOpen && (
        <div className="menu tile-menu" role="menu" onMouseLeave={() => setMenuOpen(false)}>
          {board.archived ? (
            <>
              <button role="menuitem" onClick={() => onAction("restore")}>Restore</button>
              <button role="menuitem" className="danger" onClick={() => onAction("delete")}>Delete</button>
            </>
          ) : (
            <button role="menuitem" onClick={() => onAction("archive")}>Archive</button>
          )}
        </div>
      )}
    </li>
  );
}

/** The dashed "+ New board" tile. Click it and it turns into a small form. */
function NewBoardTile({ onCreate }: { onCreate: (title: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreate(title.trim());
    setTitle("");
    setOpen(false);
  }

  if (!open)
    return (
      <li>
        <button className="new-board-tile" onClick={() => setOpen(true)}>
          + New board
        </button>
      </li>
    );
  return (
    <li>
      <form className="new-board-tile open" onSubmit={submit}>
        <input
          autoFocus
          placeholder="Board title"
          aria-label="New board title"
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        />
        <div className="row">
          <button className="btn btn-primary btn-small">Create</button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </form>
    </li>
  );
}
