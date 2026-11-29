export const POINTS = [200, 400, 600] as const;
export type Points = (typeof POINTS)[number];
export interface Cell {
  question: string;
  answer: string;
}
export interface Paragraph {
  name: string;
  cells: Record<Points, Cell>;
}
export interface Lesson {
  id: string;
  title: string;
  teams: [string, string];
  timer: number;
  paragraphs: Paragraph[];
  updatedAt: number;
}
export interface Play {
  scores: [number, number];
  used: Record<string, 0 | 1 | -1>;
}

export const MIN_PARAGRAPHS = 2;
export const MAX_PARAGRAPHS = 6;
export const TIMERS = [0, 20, 30, 45, 60, 90] as const;
export const DEFAULT_TEAMS: [string, string] = ["الفريق الأزرق", "الفريق البرتقالي"];

const LESSONS = "ain-class-lessons-v1";
const PLAY = "ain-class-play-v1:";

export const newId = () => crypto.randomUUID();
export const emptyParagraph = (): Paragraph => ({
  name: "",
  cells: {
    200: { question: "", answer: "" },
    400: { question: "", answer: "" },
    600: { question: "", answer: "" },
  },
});
export const newLesson = (): Lesson => ({
  id: newId(),
  title: "",
  teams: [...DEFAULT_TEAMS],
  timer: 0,
  paragraphs: [emptyParagraph(), emptyParagraph()],
  updatedAt: Date.now(),
});
export const hasCell = (p: Paragraph, points: Points) =>
  Boolean(p.cells[points].question.trim() && p.cells[points].answer.trim());
export const cellKey = (paragraph: number, points: Points) => `${paragraph}:${points}`;

export function lessonErrors(lesson: Lesson): string[] {
  const errors: string[] = [];
  if (!lesson.title.trim()) errors.push("اكتب عنوان الدرس.");
  if (lesson.teams.some((name) => !name.trim())) errors.push("اكتب اسمي الفريقين.");
  if (lesson.paragraphs.length < MIN_PARAGRAPHS || lesson.paragraphs.length > MAX_PARAGRAPHS)
    errors.push("عدد الفقرات من فقرتين إلى ست فقرات.");
  lesson.paragraphs.forEach((p, i) => {
    const label = p.name.trim() || `الفقرة ${i + 1}`;
    if (!p.name.trim()) errors.push(`اكتب اسم الفقرة ${i + 1}.`);
    for (const points of [200, 400] as const)
      if (!hasCell(p, points)) errors.push(`${label}: سؤال ${points} وإجابته مطلوبان.`);
    const extra = p.cells[600];
    if (Boolean(extra.question.trim()) !== Boolean(extra.answer.trim()))
      errors.push(`${label}: أكمل سؤال 600 وإجابته، أو اتركهما فارغين.`);
  });
  return errors;
}

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("ملف الدرس غير صالح.");
  return value as Record<string, unknown>;
};
const text = (value: unknown, max: number) => {
  if (typeof value !== "string") throw Error("ملف الدرس غير صالح.");
  return value.slice(0, max);
};

export function parseLesson(input: unknown): Lesson {
  const data = record(input);
  if (!Array.isArray(data.teams) || data.teams.length !== 2 || !Array.isArray(data.paragraphs))
    throw Error("ملف الدرس غير صالح.");
  const paragraphs = data.paragraphs.map((value): Paragraph => {
    const p = record(value);
    const cells = record(p.cells);
    const result = emptyParagraph();
    result.name = text(p.name, 60);
    for (const points of POINTS) {
      const cell = record(cells[points] ?? { question: "", answer: "" });
      result.cells[points] = { question: text(cell.question, 600), answer: text(cell.answer, 400) };
    }
    return result;
  });
  const lesson: Lesson = {
    id: typeof data.id === "string" && /^[\w-]{1,64}$/.test(data.id) ? data.id : newId(),
    title: text(data.title, 100),
    teams: [text(data.teams[0], 32), text(data.teams[1], 32)],
    timer: TIMERS.find((t) => t === data.timer) ?? 0,
    paragraphs,
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : Date.now(),
  };
  const errors = lessonErrors(lesson);
  if (errors.length) throw Error(errors[0]);
  return lesson;
}

const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export function loadLessons(): Lesson[] {
  const stored = read(LESSONS);
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((item) => {
    try {
      return [parseLesson(item)];
    } catch {
      return [];
    }
  });
}
export function saveLesson(lesson: Lesson): boolean {
  const others = loadLessons().filter((item) => item.id !== lesson.id);
  return write(LESSONS, [{ ...lesson, updatedAt: Date.now() }, ...others]);
}
export function deleteLesson(id: string) {
  write(LESSONS, loadLessons().filter((item) => item.id !== id));
  clearPlay(id);
}

export const freshPlay = (): Play => ({ scores: [0, 0], used: {} });
export function loadPlay(id: string): Play {
  const stored = read(PLAY + id) as Partial<Play> | null;
  if (!stored || !Array.isArray(stored.scores) || !stored.used || typeof stored.used !== "object")
    return freshPlay();
  return {
    scores: [Number(stored.scores[0]) || 0, Number(stored.scores[1]) || 0],
    used: stored.used,
  };
}
export const savePlay = (id: string, play: Play) => write(PLAY + id, play);
export function clearPlay(id: string) {
  try {
    localStorage.removeItem(PLAY + id);
  } catch {}
}

export function exportLesson(lesson: Lesson) {
  const blob = new Blob([JSON.stringify(lesson, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `ain-class-${lesson.title.trim().replace(/[\\/:*?"<>|\s]+/g, "-") || "lesson"}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
