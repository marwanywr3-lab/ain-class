import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { API, api, classLink, listCloudLessons, uploadLesson, useSession, type CloudLesson } from "./api";
import {
  countQuestions,
  deleteLesson,
  exportLesson,
  keepNewest,
  loadLessons,
  newId,
  parseLesson,
  saveLesson,
  type Lesson,
} from "./lesson";
import { BrandMark } from "./BrandMark";
import bulbulHead from "./bulbul-head.png";

const LIBRARY_STATE = { pending: "بانتظار مراجعة المشرف", approved: "منشور في المكتبة", rejected: "رفضه المشرف" };

export function Home() {
  const session = useSession();
  const [lessons, setLessons] = useState(loadLessons);
  const [cloud, setCloud] = useState<CloudLesson[] | null>(null);
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");

  const refresh = useCallback(async () => {
    try {
      setCloud(await listCloudLessons());
    } catch (error) {
      setMessage((error as Error).message);
    }
  }, []);
  useEffect(() => {
    if (!session) {
      setCloud(null);
      return;
    }
    // A short delay lets an upload started by the editor finish before listing.
    const timer = setTimeout(() => void refresh(), 600);
    return () => clearTimeout(timer);
  }, [session?.token, refresh]);

  const run = async (task: () => Promise<unknown>, success: string) => {
    setMessage("");
    try {
      await task();
      await refresh();
      setMessage(success);
    } catch (error) {
      setMessage((error as Error).message);
    }
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1_000_000) throw Error("الملف أكبر من المتوقع لدرس واحد.");
      const lesson = { ...parseLesson(JSON.parse(await file.text())), id: newId() };
      if (!saveLesson(lesson)) throw Error("تعذر الحفظ في هذا المتصفح.");
      setLessons(loadLessons());
      setMessage(`تم استيراد «${lesson.title}».`);
    } catch (error) {
      setMessage(error instanceof SyntaxError ? "الملف ليس بصيغة JSON صحيحة." : (error as Error).message);
    } finally {
      input.value = "";
    }
  };

  const openCode = (event: FormEvent) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (value) location.hash = `#/c/${value}`;
  };

  const openCloud = (lesson: Lesson, page: "play" | "edit") => {
    const saved = keepNewest(lesson);
    if (saved) location.hash = `#/${page}/${saved.id}`;
    else setMessage("تعذر الحفظ في هذا المتصفح.");
  };

  return (
    <main>
      <section className="hero">
        <div className="hero-content">
          <BrandMark className="hero-logo" />
          <p>حوّل درسك إلى مسابقة ممتعة بين فريقين على السبورة الذكية في ١٠ إلى ١٥ دقيقة.</p>
          <div className="hero-actions">
            <a className="button primary" href="#/new">إنشاء class</a>
            <label className="button">
              استيراد درس
              <input className="visually-hidden" type="file" accept=".json,application/json" onChange={importFile} />
            </label>
          </div>
          {API && (
            <form className="code-form" onSubmit={openCode}>
              <input
                aria-label="رمز الدرس"
                placeholder="رمز الدرس"
                value={code}
                maxLength={8}
                dir="ltr"
                autoComplete="off"
                onChange={(e) => setCode(e.target.value)}
              />
              <button className="primary" disabled={code.trim().length !== 8}>فتح</button>
            </form>
          )}
          <div className="hero-ecosystem">
            <a className="eco-card" href="https://bulbul.marwanbarbood.com">
              <span className="eco-brand" role="img" aria-label="بلبل">
                <img src={bulbulHead} alt="" />
                <strong>بلبل</strong>
              </span>
              <span>لعبة الأسئلة العامة</span>
            </a>
          </div>
        </div>
      </section>

      <div className="home">
        {message && <p className="notice" role="status">{message}</p>}

        {session && (
          <section className="lessons">
            <h2>دروسي السحابية</h2>
            <p className="muted">رمز الدرس يفتح الأسئلة وإجاباتها، فلا تشاركه مع الطلاب.</p>
            {cloud === null ? (
              <p className="empty" role="status">جارٍ التحميل…</p>
            ) : cloud.length === 0 ? (
              <p className="empty">لا توجد دروس في السحابة بعد. ارفع درسًا من دروس هذا الجهاز.</p>
            ) : (
              <ul>
                {cloud.map(({ lesson, code, library, note }) => (
                  <li key={lesson.id}>
                    <div>
                      <h3>{lesson.title}</h3>
                      <p className="muted">
                        الرمز: <bdi className="code">{code}</bdi> · الأسئلة: {countQuestions(lesson)}
                      </p>
                      {library && (
                        <p className={`badge ${library}`}>
                          {LIBRARY_STATE[library]}
                          {library === "rejected" && note ? `: ${note}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="row">
                      <button type="button" className="primary" onClick={() => openCloud(lesson, "play")}>تشغيل</button>
                      <button type="button" onClick={() => openCloud(lesson, "edit")}>تعديل</button>
                      <button
                        type="button"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(classLink(code))
                            .then(() => setMessage("نُسخ رابط الدرس."))
                            .catch(() => setMessage(classLink(code)))
                        }
                      >
                        نسخ الرابط
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const question = library === "approved"
                            ? "سيُسحب الدرس من المكتبة حتى يعتمده المشرف من جديد. متابعة؟"
                            : "إرسال الدرس للمشرف لنشره في المكتبة باسمك؟";
                          if (!confirm(question)) return;
                          void run(() => api(`/lessons/${lesson.id}/submit`, { method: "POST" }), "أُرسل الدرس للمراجعة.");
                        }}
                      >
                        اقتراح للمكتبة
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          if (!confirm(`حذف «${lesson.title}» من السحابة ومن المكتبة؟`)) return;
                          void run(() => api(`/lessons/${lesson.id}`, { method: "DELETE" }), "حُذف الدرس من السحابة.");
                        }}
                      >
                        حذف من السحابة
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="lessons">
          <h2>دروس هذا الجهاز</h2>
          <p className="muted">
            {session
              ? "محفوظة في هذا المتصفح. ارفعها إلى السحابة لتفتحها من أي جهاز."
              : "تُحفظ الدروس في هذا الجهاز والمتصفح فقط. صدّر الدرس لنقله إلى جهاز آخر."}
            {API && !session && <> أو <a href="#/account">سجّل الدخول</a> لحفظها في السحابة.</>}
          </p>
          {lessons.length === 0 ? (
            <p className="empty">لا توجد دروس بعد. ابدأ بإنشاء class أو استيراد ملف.</p>
          ) : (
            <ul>
              {lessons.map((lesson) => {
                const remote = cloud?.find((item) => item.lesson.id === lesson.id);
                const synced = remote && remote.lesson.updatedAt >= lesson.updatedAt;
                return (
                  <li key={lesson.id}>
                    <div>
                      <h3>{lesson.title}</h3>
                      <p className="muted">
                        الفقرات: {lesson.paragraphs.length} · الأسئلة: {countQuestions(lesson)}
                        {synced ? " · محفوظ في السحابة" : ""}
                      </p>
                    </div>
                    <div className="row">
                      <a className="button primary" href={`#/play/${lesson.id}`}>تشغيل</a>
                      <a className="button" href={`#/edit/${lesson.id}`}>تعديل</a>
                      {session && cloud && !synced && !lesson.id.startsWith("lib-") && (
                        <button type="button" onClick={() => void run(() => uploadLesson(lesson), "رُفع الدرس إلى السحابة.")}>
                          {remote ? "تحديث السحابة" : "رفع للسحابة"}
                        </button>
                      )}
                      <button type="button" onClick={() => exportLesson(lesson)}>تصدير</button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          if (!confirm(`حذف «${lesson.title}» من هذا الجهاز؟`)) return;
                          deleteLesson(lesson.id);
                          setLessons(loadLessons());
                        }}
                      >
                        حذف
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
