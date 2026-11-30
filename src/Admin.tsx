import { useState, type FormEvent } from "react";
import { API, api, type Submission } from "./api";
import { LessonForm } from "./LessonForm";
import { POINTS, hasCell, type Lesson } from "./model";

const LABELS = { pending: "بانتظار المراجعة", approved: "المعتمدة", rejected: "المرفوضة" } as const;
type Status = keyof typeof LABELS;
const STORE = "ain-class-admin-key";

export function Admin() {
  // Kept for this tab only, so closing it signs the supervisor out.
  const [key, setKey] = useState(() => sessionStorage.getItem(STORE) ?? "");
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<Status>("pending");
  const [entries, setEntries] = useState<Submission[] | null>(null);
  const [editing, setEditing] = useState<Submission | null>(null);
  const [error, setError] = useState("");

  const load = async (next: Status, secret = key) => {
    setStatus(next);
    setEntries(null);
    setError("");
    try {
      const data = await api<{ entries: Submission[] }>(`/admin/library?status=${next}`, { key: secret });
      sessionStorage.setItem(STORE, secret);
      setKey(secret);
      setEntries(data.entries);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const review = async (entry: Submission, next: Status, lesson?: Lesson, note = "") => {
    await api(`/admin/library/${entry.id}`, {
      method: "PUT",
      key,
      body: { status: next, submittedAt: entry.submittedAt, lesson, note },
    });
    setEditing(null);
    await load(status);
  };
  const act = (entry: Submission, next: Status, note = "") =>
    void review(entry, next, undefined, note).catch((e: Error) => setError(e.message));

  const signOut = () => {
    sessionStorage.removeItem(STORE);
    setKey("");
    setEntries(null);
    setEditing(null);
    setTyped("");
  };

  if (!API)
    return (
      <main className="editor">
        <p className="empty">لوحة المشرف لم تُفعَّل بعد.</p>
      </main>
    );

  if (editing)
    return (
      <main className="editor">
        <h1>مراجعة وتعديل</h1>
        <p className="muted">المعلم: {editing.teacher} · {editing.email}</p>
        <LessonForm
          initial={editing.lesson}
          submitLabel="حفظ واعتماد"
          onSubmit={async (lesson) => {
            try {
              await review(editing, "approved", lesson);
              return [];
            } catch (e) {
              return [(e as Error).message];
            }
          }}
          onCancel={() => setEditing(null)}
        />
      </main>
    );

  return (
    <main className="editor">
      <h1>لوحة المشرف</h1>
      {error && <p className="errors" role="alert">{error}</p>}
      {!entries && (
        <form
          className="card"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void load(status, typed || key);
          }}
        >
          <label>
            مفتاح المشرف
            <input type="password" autoComplete="off" required={!key} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <button className="primary">فتح اللوحة</button>
        </form>
      )}
      {entries && (
        <>
          <div className="row">
            {(Object.keys(LABELS) as Status[]).map((name) => (
              <button key={name} type="button" className={name === status ? "primary" : ""} onClick={() => void load(name)}>
                {LABELS[name]}
              </button>
            ))}
            <button type="button" onClick={signOut}>خروج</button>
          </div>
          {entries.length === 0 && <p className="empty">لا توجد دروس في هذا القسم.</p>}
          {entries.map((entry) => (
            <article className="card review" key={`${entry.id}-${entry.submittedAt}`}>
              <h2>{entry.lesson.title}</h2>
              <p className="muted">المعلم: {entry.teacher} · {entry.email}</p>
              {entry.note && <p className="muted">ملاحظة: {entry.note}</p>}
              <details>
                <summary>عرض الأسئلة</summary>
                {entry.lesson.paragraphs.map((p, i) => (
                  <div key={i}>
                    <h3>{p.name}</h3>
                    <dl>
                      {POINTS.filter((points) => hasCell(p, points)).map((points) => (
                        <div key={points}>
                          <dt>{points}: {p.cells[points].question}</dt>
                          <dd>{p.cells[points].answer}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </details>
              <div className="row">
                {status !== "approved" && <button type="button" className="primary" onClick={() => act(entry, "approved")}>اعتماد</button>}
                <button type="button" onClick={() => setEditing(entry)}>تعديل واعتماد</button>
                {status !== "rejected" && (
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      const note = prompt("سبب الرفض (يظهر للمعلم، اختياري):", "");
                      if (note !== null) act(entry, "rejected", note);
                    }}
                  >
                    رفض
                  </button>
                )}
              </div>
            </article>
          ))}
        </>
      )}
    </main>
  );
}
