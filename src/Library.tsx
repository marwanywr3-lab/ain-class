import { useEffect, useState } from "react";
import { API, api, type LibraryEntry } from "./api";
import { keepNewest, parseLesson } from "./lesson";

export function Library() {
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ entries: LibraryEntry[] }>("/library")
      .then((data) => setEntries(data.entries))
      .catch((e: Error) => setError(e.message));
  }, []);

  const open = async (id: string) => {
    setError("");
    try {
      const data = await api<{ lesson: unknown }>(`/library/${id}`);
      // A separate local id keeps a library copy apart from the teacher's own lessons.
      const saved = keepNewest({ ...parseLesson(data.lesson), id: `lib-${id}` });
      if (!saved) throw Error("تعذر الحفظ في هذا المتصفح.");
      location.hash = `#/play/${saved.id}`;
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const query = search.trim();
  const shown = entries?.filter((e) => !query || [e.title, e.teacher, ...e.paragraphs].some((t) => t.includes(query)));

  return (
    <main className="editor">
      <h1>مكتبة المدارس</h1>
      <p className="muted">دروس راجعها المشرف واعتمدها، منشورة بأسماء معلميها.</p>
      {error && <p className="errors" role="alert">{error}</p>}
      {!API && <p className="empty">المكتبة لم تُفعَّل بعد.</p>}
      {entries && (
        <label>
          بحث
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="عنوان الدرس أو اسم المعلم" />
        </label>
      )}
      {API && !entries && !error && <p className="empty" role="status">جارٍ التحميل…</p>}
      {shown && shown.length === 0 && <p className="empty">لا توجد دروس مطابقة.</p>}
      <section className="lessons">
        <ul>
          {shown?.map((entry) => (
            <li key={entry.id}>
              <div>
                <h3>{entry.title}</h3>
                <p className="muted">المعلم: {entry.teacher} · الأسئلة: {entry.questions}</p>
                <p className="muted">{entry.paragraphs.join("، ")}</p>
              </div>
              <button type="button" className="primary" onClick={() => void open(entry.id)}>تشغيل</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
