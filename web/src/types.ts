// Shapes of the JSON the API returns. TypeScript checks every component uses them correctly.

export interface User {
  id: string;
  name: string;
  email: string;
}

export type LabelColor = "green" | "yellow" | "orange" | "red" | "purple" | "blue" | "sky" | "pink" | "gray";

export interface Label {
  id: string;
  name: string;
  color: LabelColor;
  boardId: string;
}

/** A card as shown on the board (a summary). */
export interface Card {
  id: string;
  title: string;
  description: string;
  dueDate: string | null; // ISO date text, e.g. "2027-01-15T00:00:00.000Z"
  position: number;
  listId: string;
  labels: Label[];
  assignees: User[];
  commentCount: number;
  checklistTotal: number;
  checklistDone: number;
}

export interface List {
  id: string;
  title: string;
  position: number;
  boardId: string;
  cards: Card[];
}

export interface BoardSummary {
  id: string;
  title: string;
  archived: boolean;
  ownerId: string;
  listCount: number;
  cardCount: number;
}

export interface Board {
  id: string;
  title: string;
  archived: boolean;
  ownerId: string;
  members: User[]; // owner first
  labels: Label[];
  lists: List[];
}

export interface Comment {
  id: string;
  body: string;
  createdAt: string;
  author: User;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  position: number;
}

export interface Checklist {
  id: string;
  title: string;
  items: ChecklistItem[];
}

export interface Activity {
  id: string;
  type: string;
  message: string;
  createdAt: string;
  user: User;
}

/** Everything the card dialog shows. */
export interface CardDetail extends Card {
  list: { id: string; title: string; boardId: string };
  comments: Comment[];
  checklists: Checklist[];
  activity: Activity[];
}

export interface Filter {
  q: string;
  labelId: string;
  assigneeId: string;
  due: "" | "overdue" | "week" | "none";
}
