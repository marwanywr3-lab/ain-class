import { parseLesson, type Lesson } from "./model";

export * from "./model";

export interface Play {
  scores: [number, number];
  used: Record<string, 0 | 1 | -1>;
}

const LESSONS = "ain-class-lessons-v1";
const PLAY = "ain-class-play-v1:";

export const cellKey = (paragraph: number, points: number) => `${paragraph}:${points}`;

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
export const findLesson = (id: string) => loadLessons().find((item) => item.id === id) ?? null;
export function saveLesson(lesson: Lesson, updatedAt = Date.now()): Lesson | null {
  const saved = { ...lesson, updatedAt };
  const others = loadLessons().filter((item) => item.id !== lesson.id);
  return write(LESSONS, [saved, ...others]) ? saved : null;
}
// Keeps whichever copy is newer, so opening an older cloud copy never overwrites local edits.
export function keepNewest(lesson: Lesson): Lesson | null {
  const local = findLesson(lesson.id);
  if (local && local.updatedAt >= lesson.updatedAt) return local;
  const saved = saveLesson(lesson, lesson.updatedAt);
  if (saved) clearPlay(saved.id);
  return saved;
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
