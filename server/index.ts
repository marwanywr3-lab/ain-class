import { countQuestions, LESSON_ID, parseLesson, type Lesson } from "../src/model.ts";

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  ADMIN_KEY?: string;
  AUTH_LIMITER?: RateLimit;
  CODE_LIMITER?: RateLimit;
}
interface User {
  id: string;
  name: string;
  email: string;
}

const SESSION_MS = 30 * 86400000;
const MAX_LESSONS = 200;
const MAX_BODY = 120000;
// Workers caps PBKDF2 at 100,000 iterations.
const ITERATIONS = 100000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const STATUSES = ["pending", "approved", "rejected"];

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const json = (value: unknown, status = 200) => Response.json(value, { status });
const encoder = new TextEncoder();
const base64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const sha256 = async (value: string) =>
  base64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));

async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: ITERATIONS },
    key,
    256,
  );
  return base64(new Uint8Array(bits));
}
function sameText(a: string, b: string) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > MAX_BODY) throw new HttpError(413, "حجم الطلب أكبر من المسموح.");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "بيانات الطلب غير صالحة.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "بيانات الطلب غير صالحة.");
  return value as Record<string, unknown>;
}
function readLesson(value: unknown, id?: string): Lesson {
  try {
    const lesson = parseLesson(value);
    return id ? { ...lesson, id } : lesson;
  } catch (error) {
    throw new HttpError(400, (error as Error).message);
  }
}
const ip = (req: Request) => req.headers.get("CF-Connecting-IP") || "local";
async function limit(limiter: RateLimit | undefined, key: string) {
  const result = await limiter?.limit({ key });
  if (result && !result.success) throw new HttpError(429, "محاولات كثيرة، انتظر دقيقة ثم حاول مجددًا.");
}
const bearer = (req: Request) => req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1] ?? "";

async function startSession(env: Env, user: User) {
  const token = base64(random(32));
  const now = Date.now();
  await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND expires_at<?").bind(user.id, now).run();
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
    .bind(await sha256(token), user.id, now + SESSION_MS)
    .run();
  return json({ token, user: { name: user.name, email: user.email } });
}
async function requireUser(req: Request, env: Env): Promise<User> {
  const token = bearer(req);
  const user = token
    ? await env.DB.prepare(
        "SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
      )
        .bind(await sha256(token), Date.now())
        .first<User>()
    : null;
  if (!user) throw new HttpError(401, "سجّل الدخول أولًا.");
  return user;
}
async function requireAdmin(req: Request, env: Env) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 12) throw new HttpError(503, "لم يُضبط مفتاح المشرف على الخادم.");
  await limit(env.AUTH_LIMITER, "admin:" + ip(req));
  if (!sameText(await sha256(bearer(req)), await sha256(env.ADMIN_KEY)))
    throw new HttpError(401, "مفتاح المشرف غير صحيح.");
}

async function auth(req: Request, env: Env, action: string) {
  if (action === "me" && req.method === "GET") {
    const user = await requireUser(req, env);
    return json({ user: { name: user.name, email: user.email } });
  }
  if (req.method !== "POST") throw new HttpError(405, "طريقة غير مدعومة.");
  if (action === "logout") {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(bearer(req))).run();
    return json({ ok: true });
  }
  if (action !== "register" && action !== "login") throw new HttpError(404, "غير موجود.");
  await limit(env.AUTH_LIMITER, "auth:" + ip(req));
  const input = await readBody(req);
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new HttpError(400, "اكتب بريدًا إلكترونيًا صحيحًا.");
  if (password.length < 8 || password.length > 128) throw new HttpError(400, "كلمة المرور من ٨ أحرف على الأقل.");
  const row = await env.DB.prepare("SELECT id,name,email,salt,hash FROM users WHERE email=?")
    .bind(email)
    .first<User & { salt: string; hash: string }>();

  if (action === "login") {
    await limit(env.AUTH_LIMITER, "login:" + email);
    // Hash even when the account is missing so timing does not reveal which emails exist.
    const hash = await hashPassword(password, row?.salt ?? "missing-account");
    if (!row || !sameText(hash, row.hash)) throw new HttpError(401, "البريد أو كلمة المرور غير صحيحة.");
    return startSession(env, row);
  }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 2 || name.length > 60) throw new HttpError(400, "اكتب اسمًا من حرفين إلى ٦٠ حرفًا.");
  if (row) throw new HttpError(409, "هذا البريد مسجل مسبقًا.");
  const user = { id: crypto.randomUUID(), name, email };
  const salt = base64(random(16));
  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO users(id,name,email,salt,hash,created_at) VALUES(?,?,?,?,?,?)",
  )
    .bind(user.id, name, email, salt, await hashPassword(password, salt), Date.now())
    .run();
  if (!inserted.meta.changes) throw new HttpError(409, "هذا البريد مسجل مسبقًا.");
  return startSession(env, user);
}

const newCode = () => Array.from(random(8), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");

async function lessons(req: Request, env: Env, id: string | undefined, action: string | undefined) {
  const user = await requireUser(req, env);
  if (!id) {
    if (req.method !== "GET") throw new HttpError(405, "طريقة غير مدعومة.");
    const rows = await env.DB.prepare(
      "SELECT l.code,l.payload,s.status AS library,s.note FROM lessons l LEFT JOIN library s ON s.user_id=l.user_id AND s.lesson_id=l.id WHERE l.user_id=? ORDER BY l.updated_at DESC",
    )
      .bind(user.id)
      .all<{ code: string; payload: string; library: string | null; note: string | null }>();
    return json({
      lessons: rows.results.map((row) => ({
        code: row.code,
        library: row.library,
        note: row.note ?? "",
        lesson: JSON.parse(row.payload) as Lesson,
      })),
    });
  }
  if (!LESSON_ID.test(id)) throw new HttpError(400, "معرّف الدرس غير صالح.");
  const existing = await env.DB.prepare("SELECT code,payload FROM lessons WHERE user_id=? AND id=?")
    .bind(user.id, id)
    .first<{ code: string; payload: string }>();

  if (action === "submit" && req.method === "POST") {
    if (!existing) throw new HttpError(404, "احفظ الدرس في السحابة أولًا.");
    // A resubmission replaces the old entry and goes back to review.
    await env.DB.prepare(
      "INSERT INTO library(id,user_id,lesson_id,teacher_name,payload,status,note,submitted_at) VALUES(?,?,?,?,?,'pending','',?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET teacher_name=excluded.teacher_name,payload=excluded.payload,status='pending',note='',submitted_at=excluded.submitted_at,reviewed_at=NULL",
    )
      .bind(crypto.randomUUID(), user.id, id, user.name, existing.payload, Date.now())
      .run();
    return json({ ok: true, library: "pending" });
  }
  if (action) throw new HttpError(404, "غير موجود.");
  if (req.method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM library WHERE user_id=? AND lesson_id=?").bind(user.id, id),
      env.DB.prepare("DELETE FROM lessons WHERE user_id=? AND id=?").bind(user.id, id),
    ]);
    return json({ ok: true });
  }
  if (req.method !== "PUT") throw new HttpError(405, "طريقة غير مدعومة.");
  const lesson = readLesson((await readBody(req)).lesson, id);
  const payload = JSON.stringify(lesson);
  if (existing) {
    await env.DB.prepare("UPDATE lessons SET payload=?,updated_at=? WHERE user_id=? AND id=?")
      .bind(payload, lesson.updatedAt, user.id, id)
      .run();
    return json({ code: existing.code });
  }
  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM lessons WHERE user_id=?")
    .bind(user.id)
    .first<{ total: number }>();
  if ((count?.total ?? 0) >= MAX_LESSONS) throw new HttpError(409, "وصلت إلى الحد الأعلى للدروس المحفوظة.");
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const result = await env.DB.prepare(
      "INSERT OR IGNORE INTO lessons(user_id,id,code,payload,updated_at) VALUES(?,?,?,?,?)",
    )
      .bind(user.id, id, code, payload, lesson.updatedAt)
      .run();
    if (result.meta.changes) return json({ code }, 201);
  }
  throw new HttpError(409, "تعذر حفظ الدرس، حاول مرة أخرى.");
}

async function classByCode(req: Request, env: Env, code: string) {
  if (req.method !== "GET") throw new HttpError(405, "طريقة غير مدعومة.");
  await limit(env.CODE_LIMITER, "code:" + ip(req));
  const row = await env.DB.prepare("SELECT payload FROM lessons WHERE code=?")
    .bind(code.toUpperCase())
    .first<{ payload: string }>();
  if (!row) throw new HttpError(404, "لا يوجد درس بهذا الرمز.");
  return json({ lesson: JSON.parse(row.payload) as Lesson });
}

async function publicLibrary(req: Request, env: Env, id: string | undefined) {
  if (req.method !== "GET") throw new HttpError(405, "طريقة غير مدعومة.");
  if (id) {
    const row = await env.DB.prepare("SELECT teacher_name,payload FROM library WHERE id=? AND status='approved'")
      .bind(id)
      .first<{ teacher_name: string; payload: string }>();
    if (!row) throw new HttpError(404, "الدرس غير متاح في المكتبة.");
    return json({ teacher: row.teacher_name, lesson: JSON.parse(row.payload) as Lesson });
  }
  const rows = await env.DB.prepare(
    "SELECT id,teacher_name,payload FROM library WHERE status='approved' ORDER BY reviewed_at DESC LIMIT 200",
  ).all<{ id: string; teacher_name: string; payload: string }>();
  return json({
    entries: rows.results.map((row) => {
      const lesson = JSON.parse(row.payload) as Lesson;
      return {
        id: row.id,
        teacher: row.teacher_name,
        title: lesson.title,
        paragraphs: lesson.paragraphs.map((p) => p.name),
        questions: countQuestions(lesson),
      };
    }),
  });
}

async function adminLibrary(req: Request, env: Env, url: URL, id: string | undefined) {
  await requireAdmin(req, env);
  if (!id && req.method === "GET") {
    const status = url.searchParams.get("status") ?? "pending";
    if (!STATUSES.includes(status)) throw new HttpError(400, "حالة غير صالحة.");
    const rows = await env.DB.prepare(
      "SELECT s.id,s.teacher_name,u.email,s.status,s.note,s.submitted_at,s.payload FROM library s JOIN users u ON u.id=s.user_id WHERE s.status=? ORDER BY s.submitted_at LIMIT 100",
    )
      .bind(status)
      .all<{ id: string; teacher_name: string; email: string; status: string; note: string; submitted_at: number; payload: string }>();
    return json({
      entries: rows.results.map((row) => ({
        id: row.id,
        teacher: row.teacher_name,
        email: row.email,
        status: row.status,
        note: row.note,
        submittedAt: row.submitted_at,
        lesson: JSON.parse(row.payload) as Lesson,
      })),
    });
  }
  if (!id || req.method !== "PUT") throw new HttpError(405, "طريقة غير مدعومة.");
  const input = await readBody(req);
  if (typeof input.status !== "string" || !STATUSES.includes(input.status)) throw new HttpError(400, "حالة غير صالحة.");
  if (typeof input.submittedAt !== "number") throw new HttpError(400, "بيانات المراجعة ناقصة.");
  const payload = input.lesson === undefined ? null : JSON.stringify(readLesson(input.lesson));
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 300) : "";
  // submitted_at guards against approving content the teacher replaced after the admin loaded it.
  const result = await env.DB.prepare(
    "UPDATE library SET status=?,note=?,payload=COALESCE(?,payload),reviewed_at=? WHERE id=? AND submitted_at=?",
  )
    .bind(input.status, note, payload, Date.now(), id, input.submittedAt)
    .run();
  if (!result.meta.changes) throw new HttpError(409, "تغيّر هذا الطلب؛ حدّث القائمة ثم راجعه.");
  return json({ ok: true });
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const [first, second, third, extra] = url.pathname.split("/").slice(1);
  if (extra !== undefined) throw new HttpError(404, "غير موجود.");
  if (first === "health") return json({ ok: true, admin: (env.ADMIN_KEY?.length ?? 0) >= 12 });
  if (first === "auth" && second && !third) return auth(req, env, second);
  if (first === "lessons") return lessons(req, env, second, third);
  if (first === "classes" && second && !third) return classByCode(req, env, second);
  if (first === "library" && !third) return publicLibrary(req, env, second);
  if (first === "admin" && second === "library") return adminLibrary(req, env, url, third);
  throw new HttpError(404, "غير موجود.");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get("Origin");
    if (origin && !env.ALLOWED_ORIGINS.split(",").includes(origin)) return json({ error: "مصدر غير مسموح." }, 403);
    let response: Response;
    if (req.method === "OPTIONS") response = new Response(null, { status: 204 });
    else
      try {
        response = await route(req, env);
      } catch (error) {
        if (error instanceof HttpError) response = json({ error: error.message }, error.status);
        else {
          console.error(error);
          response = json({ error: "تعذر تنفيذ العملية." }, 500);
        }
      }
    const headers = new Headers(response.headers);
    if (origin) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type,Authorization");
      headers.set("Vary", "Origin");
    }
    headers.set("Cache-Control", "no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(response.body, { status: response.status, headers });
  },
};
