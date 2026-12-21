import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { initials } from "../App.tsx";
import { dueStatus } from "../lib/filter.ts";
import type { Card } from "../types.ts";

interface Props {
  card: Card;
  onOpen: (cardId: string) => void;
  dragDisabled: boolean;
}

/** One card on the board. Draggable; click to open its details. */
export function CardTile({ card, onOpen, dragDisabled }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", listId: card.listId },
    disabled: dragDisabled,
  });
  const due = dueStatus(card.dueDate);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`card-tile${isDragging ? " dragging" : ""}`}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(card.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter") onOpen(card.id);
      }}
      aria-label={`Card: ${card.title}`}
    >
      {card.labels.length > 0 && (
        <div className="card-labels">
          {card.labels.map((l) => (
            <span key={l.id} className={`label label-${l.color}`} title={l.name}>
              {l.name}
            </span>
          ))}
        </div>
      )}
      <p className="card-title">{card.title}</p>
      <div className="card-badges">
        {due && <span className={`badge due-${due.state}`} title="Due date">⏰ {due.text}</span>}
        {card.description && <span className="badge" title="Has a description">☰</span>}
        {card.commentCount > 0 && <span className="badge" title="Comments">💬 {card.commentCount}</span>}
        {card.checklistTotal > 0 && (
          <span className={`badge${card.checklistDone === card.checklistTotal ? " complete" : ""}`} title="Checklist items done">
            ☑ {card.checklistDone}/{card.checklistTotal}
          </span>
        )}
        <span className="card-assignees">
          {card.assignees.map((a) => (
            <span key={a.id} className="avatar avatar-small" title={a.name}>
              {initials(a.name)}
            </span>
          ))}
        </span>
      </div>
    </li>
  );
}
