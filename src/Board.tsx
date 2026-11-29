import { useEffect, useState } from "react";
import {
  cellKey,
  freshPlay,
  hasCell,
  loadLessons,
  loadPlay,
  POINTS,
  savePlay,
  type Lesson,
  type Points,
} from "./lesson";

export function Board({ id }: { id: string }) {
  const [lesson] = useState(() => loadLessons().find((item) => item.id === id) ?? null);
  if (!lesson)
    return (
      <main className="editor">
        <p className="empty">لم نجد هذا الدرس على هذا الجهاز.</p>
        <a className="button" href="#/">العودة للرئيسية</a>
      </main>
    );
  return <Game lesson={lesson} />;
}

function Game({ lesson }: { lesson: Lesson }) {
  const [play, setPlay] = useState(() => loadPlay(lesson.id));
  const [open, setOpen] = useState<{ paragraph: number; points: Points } | null>(null);

  useEffect(() => {
    savePlay(lesson.id, play);
  }, [lesson.id, play]);

  const rows = POINTS.filter((points) => lesson.paragraphs.some((p) => hasCell(p, points)));
  const finished = lesson.paragraphs.every((p, i) =>
    POINTS.every((points) => !hasCell(p, points) || play.used[cellKey(i, points)] !== undefined),
  );
  const [first, second] = play.scores;

  const setScore = (team: 0 | 1, value: number) =>
    setPlay((current) => {
      const scores: [number, number] = [...current.scores];
      scores[team] = value;
      return { ...current, scores };
    });

  const award = (team: 0 | 1 | -1) => {
    if (!open) return;
    const { paragraph, points } = open;
    setPlay((current) => {
      const key = cellKey(paragraph, points);
      if (current.used[key] !== undefined) return current;
      const scores: [number, number] = [...current.scores];
      if (team !== -1) scores[team] += points;
      return { scores, used: { ...current.used, [key]: team } };
    });
    setOpen(null);
  };

  return (
    <main className="game">
      <section className="scorebar" aria-label="نتيجة الفريقين">
        {([0, 1] as const).map((team) => (
          <div key={team} className={`score team-${team}`}>
            <span className="score-name">{lesson.teams[team]}</span>
            <div className="score-controls">
              <button type="button" aria-label={`خصم ١٠٠ من ${lesson.teams[team]}`} onClick={() => setScore(team, play.scores[team] - 100)}>−</button>
              <input
                type="number"
                step={100}
                aria-label={`نقاط ${lesson.teams[team]}`}
                value={play.scores[team]}
                onChange={(e) => setScore(team, Math.trunc(Number(e.target.value)) || 0)}
              />
              <button type="button" aria-label={`إضافة ١٠٠ إلى ${lesson.teams[team]}`} onClick={() => setScore(team, play.scores[team] + 100)}>+</button>
            </div>
          </div>
        ))}
      </section>

      <div className="game-head">
        <h1>{lesson.title}</h1>
        <div className="row">
          <button
            type="button"
            onClick={() => {
              if (confirm("تصفير النقاط وإعادة فتح جميع الأسئلة؟")) setPlay(freshPlay());
            }}
          >
            إعادة اللعبة
          </button>
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen?.();
            }}
          >
            ملء الشاشة
          </button>
          <a className="button" href="#/">الدروس</a>
        </div>
      </div>

      {finished && (
        <p className="winner" role="status">
          {first === second ? "انتهت المسابقة بالتعادل!" : `الفائز: ${lesson.teams[first > second ? 0 : 1]}`}
        </p>
      )}

      <div className="board-scroll">
        <div className="board" style={{ gridTemplateColumns: `repeat(${lesson.paragraphs.length}, minmax(120px, 1fr))` }}>
          {lesson.paragraphs.map((p, i) => (
            <h2 key={i}>{p.name}</h2>
          ))}
          {rows.flatMap((points) =>
            lesson.paragraphs.map((p, i) => {
              const key = cellKey(i, points);
              if (!hasCell(p, points)) return <span key={key} aria-hidden="true" />;
              const result = play.used[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={result === undefined ? "tile" : `tile used ${result === -1 ? "none" : `team-${result}`}`}
                  disabled={result !== undefined}
                  aria-label={`${p.name}، ${points} نقطة${result === undefined ? "" : "، تمت الإجابة"}`}
                  onClick={() => setOpen({ paragraph: i, points })}
                >
                  {points}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {open && (
        <QuestionDialog
          key={cellKey(open.paragraph, open.points)}
          lesson={lesson}
          paragraph={open.paragraph}
          points={open.points}
          onAward={award}
          onClose={() => setOpen(null)}
        />
      )}
    </main>
  );
}

function QuestionDialog({
  lesson,
  paragraph,
  points,
  onAward,
  onClose,
}: {
  lesson: Lesson;
  paragraph: number;
  points: Points;
  onAward: (team: 0 | 1 | -1) => void;
  onClose: () => void;
}) {
  const item = lesson.paragraphs[paragraph]!;
  const cell = item.cells[points];
  const [revealed, setRevealed] = useState(false);
  const [left, setLeft] = useState(lesson.timer);

  useEffect(() => {
    if (!lesson.timer || revealed || left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [lesson.timer, revealed, left]);

  return (
    <dialog
      className="question"
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby="question-text"
    >
      <header>
        <span>{item.name} · {points} نقطة</span>
        {lesson.timer > 0 && (
          <span className={left <= 5 ? "timer urgent" : "timer"} role="timer">
            {left > 0 ? left : "انتهى الوقت"}
          </span>
        )}
        <button type="button" onClick={onClose}>إغلاق</button>
      </header>
      <p id="question-text" className="question-text">{cell.question}</p>
      {revealed ? (
        <p className="answer" role="status">{cell.answer}</p>
      ) : (
        <button type="button" className="primary reveal" onClick={() => setRevealed(true)}>إظهار الإجابة</button>
      )}
      <div className="awards">
        <span>احتساب النقاط:</span>
        <button type="button" className="team-0" onClick={() => onAward(0)}>{lesson.teams[0]}</button>
        <button type="button" className="team-1" onClick={() => onAward(1)}>{lesson.teams[1]}</button>
        <button type="button" onClick={() => onAward(-1)}>لا أحد</button>
      </div>
    </dialog>
  );
}
