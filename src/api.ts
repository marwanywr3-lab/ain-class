import { useEffect, useState } from "react";
import { parseLesson, type Lesson } from "./model";

// Empty until the deploy workflow has published the API; cloud features stay hidden then.
export const API: string = import.meta.env.VITE_API_URL ?? "";

export interface Session {
  token: string;
  user: { name: string; email: string };
}
export interface CloudLesson {
  code: string;
  library: "pending" | "approved" | "rejected" | null;
  note: string;
  lesson: Lesson;
}
export interface LibraryEntry {
  id: string;
  teacher: string;
  title: string;
  paragraphs: string[];
  questions: number;
}
export interface Submission {
  id: string;
  teacher: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  note: string;
  submittedAt: number;
  lesson: Lesson;
}

const SESSION = "ain-class-session-v1";
const CHANGED = "ain-class-session";

export function loadSession(): Session | null {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION) ?? "null") as Session | null;
    return API && stored?.token && stored.user ? stored : null;
  } catch {
    return null;
  }
}
export function setSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION, JSON.stringify(session));
    else localStorage.removeItem(SESSION);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}
export function useSession() {
  const [session, update] = useState(loadSession);
  useEffect(() => {
    const refresh = () => update(loadSession());
    window.addEventListener(CHANGED, refresh);
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  return session;
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; key?: string } = {}): Promise<T> {
  if (!API) throw Error("الخدمة السحابية لم تُفعَّل بعد.");
  const session = loadSession();
  const token = options.key ?? session?.token;
  let response: Response;
  try {
    response = await fetch(API + path, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw Error("تعذر الاتصال بالخادم.");
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) {
    // An expired session signs the teacher out instead of failing on every request.
    if (response.status === 401 && !options.key && session && !path.startsWith("/auth/login")) setSession(null);
    throw Error(data?.error ?? "تعذر تنفيذ العملية.");
  }
  return data;
}

export const uploadLesson = (lesson: Lesson) =>
  api<{ code: string }>(`/lessons/${lesson.id}`, { method: "PUT", body: { lesson } });
export const listCloudLessons = async () => (await api<{ lessons: CloudLesson[] }>("/lessons")).lessons;
export const fetchClass = async (code: string) =>
  parseLesson((await api<{ lesson: unknown }>(`/classes/${encodeURIComponent(code)}`)).lesson);
export const classLink = (code: string) => `${location.origin}${location.pathname}#/c/${code}`;
