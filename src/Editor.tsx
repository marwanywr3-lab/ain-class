import { useState } from "react";
import { loadSession, uploadLesson } from "./api";
import { clearPlay, findLesson, newLesson, saveLesson } from "./lesson";
import { LessonForm } from "./LessonForm";

export function Editor({ id }: { id?: string }) {
  const [initial] = useState(() => (id ? findLesson(id) : newLesson()));

  if (!initial)
    return (
      <main className="editor">
        <p className="empty">لم نجد هذا الدرس على هذا الجهاز.</p>
        <a className="button" href="#/">العودة للرئيسية</a>
      </main>
    );

  return (
    <main className="editor">
      <h1>{id ? "تعديل class" : "إنشاء class"}</h1>
      <LessonForm
        initial={initial}
        submitLabel="حفظ وبدء اللعب"
        onSubmit={(lesson) => {
          const saved = saveLesson(lesson);
          if (!saved) return ["تعذر الحفظ في هذا المتصفح."];
          clearPlay(saved.id);
          // The lesson is already safe locally; the home page shows whether this upload succeeded.
          if (loadSession()) void uploadLesson(saved).catch(() => {});
          location.hash = `#/play/${saved.id}`;
          return [];
        }}
        onCancel={() => {
          location.hash = "#/";
        }}
      />
    </main>
  );
}
