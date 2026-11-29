import { useEffect, useState, type FormEvent } from "react";
import {
  clearPlay,
  emptyParagraph,
  lessonErrors,
  loadLessons,
  MAX_PARAGRAPHS,
  MIN_PARAGRAPHS,
  newLesson,
  POINTS,
  saveLesson,
  TIMERS,
  type Cell,
  type Lesson,
  type Paragraph,
  type Points,
} from "./lesson";

export function Editor({ id }: { id?: string }) {
  const [lesson, setLesson] = useState<Lesson | null>(() =>
    id ? (loadLessons().find((item) => item.id === id) ?? null) : newLesson(),
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!lesson)
    return (
      <main className="editor">
        <p className="empty">لم نجد هذا الدرس على هذا الجهاز.</p>
        <a className="button" href="#/">العودة للرئيسية</a>
      </main>
    );

  const change = (next: Lesson) => {
    setLesson(next);
    setDirty(true);
  };
  const changeParagraph = (index: number, next: Paragraph) =>
    change({ ...lesson, paragraphs: lesson.paragraphs.map((p, i) => (i === index ? next : p)) });
  const changeCell = (index: number, points: Points, part: Partial<Cell>) => {
    const p = lesson.paragraphs[index]!;
    changeParagraph(index, { ...p, cells: { ...p.cells, [points]: { ...p.cells[points], ...part } } });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = lessonErrors(lesson);
    if (!found.length && !saveLesson(lesson)) found.push("تعذر الحفظ في هذا المتصفح.");
    setErrors(found);
    if (found.length) return;
    clearPlay(lesson.id);
    setDirty(false);
    location.hash = `#/play/${lesson.id}`;
  };

  return (
    <main className="editor">
      <h1>{id ? "تعديل class" : "إنشاء class"}</h1>
      <form onSubmit={submit} noValidate>
        <section className="card">
          <h2>الدرس والفرق</h2>
          <label>
            عنوان الدرس
            <input
              value={lesson.title}
              maxLength={100}
              placeholder="مثال: الجهاز الهضمي"
              onChange={(e) => change({ ...lesson, title: e.target.value })}
            />
          </label>
          <div className="grid-3">
            {([0, 1] as const).map((team) => (
              <label key={team} className={`team-field team-${team}`}>
                {team === 0 ? "الفريق الأول" : "الفريق الثاني"}
                <input
                  value={lesson.teams[team]}
                  maxLength={32}
                  onChange={(e) => {
                    const teams: [string, string] = [...lesson.teams];
                    teams[team] = e.target.value;
                    change({ ...lesson, teams });
                  }}
                />
              </label>
            ))}
            <label>
              مؤقت كل سؤال
              <select value={lesson.timer} onChange={(e) => change({ ...lesson, timer: Number(e.target.value) })}>
                {TIMERS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds ? `${seconds} ثانية` : "بدون مؤقت"}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {lesson.paragraphs.map((paragraph, index) => (
          <section className="card" key={index}>
            <div className="card-head">
              <h2>الفقرة {index + 1}</h2>
              <button
                type="button"
                className="danger"
                disabled={lesson.paragraphs.length <= MIN_PARAGRAPHS}
                onClick={() => {
                  const written = POINTS.some((p) => paragraph.cells[p].question || paragraph.cells[p].answer);
                  if (written && !confirm("حذف هذه الفقرة وأسئلتها؟")) return;
                  change({ ...lesson, paragraphs: lesson.paragraphs.filter((_, i) => i !== index) });
                }}
              >
                حذف الفقرة
              </button>
            </div>
            <label>
              اسم الفقرة
              <input
                value={paragraph.name}
                maxLength={60}
                onChange={(e) => changeParagraph(index, { ...paragraph, name: e.target.value })}
              />
            </label>
            {POINTS.map((points) => (
              <fieldset key={points}>
                <legend>
                  {points} نقطة {points === 600 ? "(اختياري)" : "(مطلوب)"}
                </legend>
                <label>
                  السؤال
                  <textarea
                    value={paragraph.cells[points].question}
                    maxLength={600}
                    onChange={(e) => changeCell(index, points, { question: e.target.value })}
                  />
                </label>
                <label>
                  الإجابة
                  <textarea
                    value={paragraph.cells[points].answer}
                    maxLength={400}
                    onChange={(e) => changeCell(index, points, { answer: e.target.value })}
                  />
                </label>
              </fieldset>
            ))}
          </section>
        ))}

        <button
          type="button"
          className="add"
          disabled={lesson.paragraphs.length >= MAX_PARAGRAPHS}
          onClick={() => change({ ...lesson, paragraphs: [...lesson.paragraphs, emptyParagraph()] })}
        >
          + إضافة فقرة ({lesson.paragraphs.length} من {MAX_PARAGRAPHS})
        </button>

        {errors.length > 0 && (
          <ul className="errors" role="alert">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}

        <div className="row actions">
          <button type="submit" className="primary">حفظ وبدء اللعب</button>
          <button
            type="button"
            onClick={() => {
              if (dirty && !confirm("الخروج دون حفظ التعديلات؟")) return;
              setDirty(false);
              location.hash = "#/";
            }}
          >
            إلغاء
          </button>
        </div>
      </form>
    </main>
  );
}
