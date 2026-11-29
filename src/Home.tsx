import { useState, type ChangeEvent } from "react";
import { deleteLesson, exportLesson, hasCell, loadLessons, newId, parseLesson, POINTS, saveLesson } from "./lesson";
import classLogo from "./logo-light.svg";
import classLogoWhite from "./logo-dark.svg";
import seenLogo from "./ainseen-white.svg";

export function Home() {
  const [lessons, setLessons] = useState(loadLessons);
  const [message, setMessage] = useState("");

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

  return (
    <main className="home">
      <section className="hero">
        <img className="hero-logo" src={classLogo} alt="عين class" />
        <p>حوّل درسك إلى مسابقة بين فريقين على السبورة الذكية في ١٠ إلى ١٥ دقيقة.</p>
        <div className="hero-actions">
          <a className="button primary" href="#/new">إنشاء class</a>
          <label className="button">
            استيراد درس
            <input className="visually-hidden" type="file" accept=".json,application/json" onChange={importFile} />
          </label>
        </div>
        <div className="hero-ecosystem">
          <a className="eco-card eco-seen" href="https://ain-seen.marwanbarbood.com">
            <img src={seenLogo} alt="عين سين" />
            <span>لعبة الأسئلة العامة</span>
          </a>
          <a className="eco-card eco-class" href="https://ain-class.marwanbarbood.com">
            <img src={classLogoWhite} alt="عين class" />
            <span>مسابقات الدروس للمعلمين</span>
          </a>
        </div>
      </section>

      {message && <p className="notice" role="status">{message}</p>}

      <section className="lessons">
        <h2>دروسي</h2>
        <p className="muted">تُحفظ الدروس في هذا الجهاز والمتصفح فقط. صدّر الدرس لنقله إلى جهاز آخر.</p>
        {lessons.length === 0 ? (
          <p className="empty">لا توجد دروس بعد. ابدأ بإنشاء class أو استيراد ملف.</p>
        ) : (
          <ul>
            {lessons.map((lesson) => {
              const count = lesson.paragraphs.reduce((n, p) => n + POINTS.filter((x) => hasCell(p, x)).length, 0);
              return (
                <li key={lesson.id}>
                  <div>
                    <h3>{lesson.title}</h3>
                    <p className="muted">الفقرات: {lesson.paragraphs.length} · الأسئلة: {count}</p>
                  </div>
                  <div className="row">
                    <a className="button primary" href={`#/play/${lesson.id}`}>تشغيل</a>
                    <a className="button" href={`#/edit/${lesson.id}`}>تعديل</a>
                    <button type="button" onClick={() => exportLesson(lesson)}>تصدير</button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        if (!confirm(`حذف «${lesson.title}» نهائيًا؟`)) return;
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
    </main>
  );
}
