import { useState, type FormEvent } from "react";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CardTile } from "./CardTile.tsx";
import type { Card, List } from "../types.ts";

interface Props {
  list: List;
  cards: Card[]; // the cards to show (may be filtered)
  onOpenCard: (cardId: string) => void;
  onAddCard: (listId: string, title: string) => Promise<void>;
  onRename: (listId: string, title: string) => void;
  onDelete: (list: List) => void;
  dragDisabled: boolean;
}

/** One list on the board: header (drag handle, rename, delete), its cards, and an "add card" form. */
export function ListColumn({ list, cards, onOpenCard, onAddCard, onRename, onDelete, dragDisabled }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `list:${list.id}`,
    data: { type: "list", listId: list.id },
    disabled: dragDisabled,
  });
  const [title, setTitle] = useState(list.title);
  const [adding, setAdding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [newCard, setNewCard] = useState("");

  async function submitCard(e: FormEvent) {
    e.preventDefault();
    if (!newCard.trim()) return;
    await onAddCard(list.id, newCard.trim());
    setNewCard("");
  }

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`list${isDragging ? " dragging" : ""}`}
      aria-label={`List: ${list.title}`}
    >
      <header className="list-header">
        <span className="drag-handle" {...attributes} {...listeners} title="Drag to reorder list" aria-label="Drag to reorder list">
          ⋮⋮
        </span>
        <input
          className="list-title"
          value={title}
          maxLength={200}
          aria-label="List title"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => (title.trim() && title !== list.title ? onRename(list.id, title.trim()) : setTitle(list.title))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span className="list-count" aria-label={`${cards.length} cards`}>· {cards.length}</span>
        <button className="icon-btn" title="List options" aria-label={`Options for list ${list.title}`} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          ⋯
        </button>
      </header>
      {menuOpen && (
        <div className="menu list-menu" role="menu" onMouseLeave={() => setMenuOpen(false)}>
          <button role="menuitem" onClick={() => { setMenuOpen(false); setAdding(true); }}>Add a card</button>
          <button role="menuitem" className="danger" onClick={() => { setMenuOpen(false); onDelete(list); }}>Delete list…</button>
        </div>
      )}

      <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ul className="card-list">
          {cards.map((card) => (
            <CardTile key={card.id} card={card} onOpen={onOpenCard} dragDisabled={dragDisabled} />
          ))}
        </ul>
      </SortableContext>

      {adding ? (
        <form className="add-card" onSubmit={submitCard}>
          <textarea
            autoFocus
            rows={2}
            placeholder="Card title"
            value={newCard}
            maxLength={200}
            onChange={(e) => setNewCard(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) submitCard(e);
              if (e.key === "Escape") setAdding(false);
            }}
          />
          <div className="row">
            <button className="btn btn-primary btn-small">Add card</button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button className="add-card-btn" onClick={() => setAdding(true)}>
          + Add a card
        </button>
      )}
    </section>
  );
}
