import { emptyFilter, isFiltering } from "../lib/filter.js";

export function FilterBar({ filter, setFilter, labels, members }) {
  const set = (field) => (e) => setFilter({ ...filter, [field]: e.target.value });
  return (
    <div className="filter-bar" role="search">
      <input type="search" placeholder="Search cards…" value={filter.q} onChange={set("q")} aria-label="Search cards" />
      <select value={filter.labelId} onChange={set("labelId")} aria-label="Filter by label">
        <option value="">Any label</option>
        {labels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name || l.color}
          </option>
        ))}
      </select>
      <select value={filter.assigneeId} onChange={set("assigneeId")} aria-label="Filter by assignee">
        <option value="">Anyone</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <select value={filter.due} onChange={set("due")} aria-label="Filter by due date">
        <option value="">Any due date</option>
        <option value="overdue">Overdue</option>
        <option value="week">Due in the next 7 days</option>
        <option value="none">No due date</option>
      </select>
      {isFiltering(filter) && (
        <button className="btn btn-ghost btn-small" onClick={() => setFilter(emptyFilter)}>
          Clear filters
        </button>
      )}
    </div>
  );
}
