import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "./index.ts";

// A minimal D1 stand-in backed by the real schema.
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(readFileSync(new URL("./0001_init.sql", import.meta.url), "utf8"));
  const prepare = (sql: string, args: any[] = []): any => ({
    bind: (...values: any[]) => prepare(sql, values),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { prepare, batch: async (statements: any[]) => Promise.all(statements.map((s) => s.run())) };
}

const adminKey = "test-" + crypto.randomUUID();
const env: any = { DB: fakeD1(), ALLOWED_ORIGINS: "https://ain-class.marwanbarbood.com", ADMIN_KEY: adminKey };
async function call(method: string, path: string, body?: unknown, token?: string, origin?: string) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;
  const response = await worker.fetch(
    new Request("https://api.test" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
  );
  const data: any = response.status === 204 ? null : await response.json();
  return { status: response.status, data, headers: response.headers };
}
const cell = (text: string) => ({ question: text + "?", answer: text });
const paragraph = (name: string) => ({
  name,
  cells: { 200: cell(name + "2"), 400: cell(name + "4"), 600: { question: "", answer: "" } },
});
const lesson = {
  id: "lesson-1",
  title: "Digestion",
  teams: ["A", "B"],
  timer: 30,
  paragraphs: [paragraph("one"), paragraph("two")],
  updatedAt: 1000,
};
const register = async (email: string) => {
  const password = crypto.randomUUID();
  const result = await call("POST", "/auth/register", { name: "Teacher " + email.split("@")[0], email, password });
  assert.equal(result.status, 200);
  return { email, password, token: result.data.token as string };
};

test("accounts, cloud lessons, class codes, and moderated library", async () => {
  const teacher = await register("a@example.test");
  const other = await register("b@example.test");
  assert.equal(
    (await call("POST", "/auth/register", { name: "Again", email: "A@example.test", password: crypto.randomUUID() })).status,
    409,
  );
  assert.equal((await call("POST", "/auth/register", { name: "Short", email: "s@example.test", password: "short" })).status, 400);
  assert.equal((await call("POST", "/auth/login", { email: teacher.email, password: crypto.randomUUID() })).status, 401);
  assert.equal((await call("POST", "/auth/login", { email: "none@example.test", password: crypto.randomUUID() })).status, 401);
  const login = await call("POST", "/auth/login", { email: teacher.email, password: teacher.password });
  assert.equal(login.status, 200);
  assert.equal((await call("GET", "/auth/me", undefined, login.data.token)).data.user.email, teacher.email);
  const stored = await env.DB.prepare("SELECT hash,salt FROM users WHERE email=?").bind(teacher.email).first();
  assert.ok(!JSON.stringify(stored).includes(teacher.password));

  assert.equal((await call("PUT", "/lessons/lesson-1", { lesson })).status, 401);
  assert.equal((await call("PUT", "/lessons/lesson-1", { lesson: { ...lesson, title: "" } }, teacher.token)).status, 400);
  assert.equal((await call("POST", "/lessons/lesson-1/submit", {}, teacher.token)).status, 404);
  const saved = await call("PUT", "/lessons/lesson-1", { lesson }, teacher.token);
  assert.equal(saved.status, 201);
  assert.match(saved.data.code, /^[A-HJ-NP-Z2-9]{8}$/);
  const again = await call("PUT", "/lessons/lesson-1", { lesson: { ...lesson, title: "New", updatedAt: 2000 } }, teacher.token);
  assert.equal(again.data.code, saved.data.code);
  assert.equal((await call("GET", "/classes/" + saved.data.code.toLowerCase())).data.lesson.title, "New");
  assert.equal((await call("GET", "/classes/AAAAAAAA")).status, 404);

  assert.equal((await call("GET", "/lessons", undefined, other.token)).data.lessons.length, 0);
  await call("DELETE", "/lessons/lesson-1", undefined, other.token);
  assert.equal((await call("GET", "/lessons", undefined, teacher.token)).data.lessons.length, 1);

  assert.equal((await call("POST", "/lessons/lesson-1/submit", {}, teacher.token)).status, 200);
  assert.equal((await call("GET", "/library")).data.entries.length, 0);
  assert.equal((await call("GET", "/admin/library")).status, 401);
  assert.equal((await call("GET", "/admin/library", undefined, teacher.token)).status, 401);
  const pending = await call("GET", "/admin/library?status=pending", undefined, adminKey);
  assert.equal(pending.data.entries.length, 1);
  const entry = pending.data.entries[0];
  assert.equal((await call("GET", "/library/" + entry.id)).status, 404);
  const stale = { status: "approved", submittedAt: entry.submittedAt - 1 };
  assert.equal((await call("PUT", "/admin/library/" + entry.id, stale, adminKey)).status, 409);
  const approve = { status: "approved", submittedAt: entry.submittedAt, lesson: { ...entry.lesson, title: "Edited" } };
  assert.equal((await call("PUT", "/admin/library/" + entry.id, approve, adminKey)).status, 200);
  const library = await call("GET", "/library");
  assert.equal(library.data.entries[0].title, "Edited");
  assert.ok(!JSON.stringify(library.data).includes("example.test"));
  assert.equal((await call("GET", "/library/" + entry.id)).data.lesson.title, "Edited");
  assert.equal((await call("GET", "/lessons", undefined, teacher.token)).data.lessons[0].library, "approved");

  await call("DELETE", "/lessons/lesson-1", undefined, teacher.token);
  assert.equal((await call("GET", "/library")).data.entries.length, 0);
  await call("POST", "/auth/logout", {}, teacher.token);
  assert.equal((await call("GET", "/lessons", undefined, teacher.token)).status, 401);
});

test("origin checks and disabled supervisor", async () => {
  assert.equal((await call("GET", "/health", undefined, undefined, "https://evil.example")).status, 403);
  const allowed = await call("OPTIONS", "/lessons", undefined, undefined, "https://ain-class.marwanbarbood.com");
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "https://ain-class.marwanbarbood.com");
  const response = await worker.fetch(new Request("https://api.test/admin/library"), { ...env, ADMIN_KEY: undefined });
  assert.equal(response.status, 503);
});
