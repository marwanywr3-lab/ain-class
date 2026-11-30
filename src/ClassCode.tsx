import { useEffect, useState } from "react";
import { fetchClass } from "./api";
import { keepNewest } from "./lesson";

export function ClassCode({ code }: { code: string }) {
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetchClass(code)
      .then((lesson) => {
        if (!live) return;
        const saved = keepNewest(lesson);
        if (!saved) throw Error("تعذر الحفظ في هذا المتصفح.");
        location.replace(`#/play/${saved.id}`);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [code]);

  return (
    <main className="editor">
      {error ? (
        <>
          <p className="errors" role="alert">{error}</p>
          <a className="button" href="#/">العودة للرئيسية</a>
        </>
      ) : (
        <p className="empty" role="status">جارٍ فتح الدرس…</p>
      )}
    </main>
  );
}
