import { useState, type FormEvent } from "react";
import { API, api, setSession, useSession, type Session } from "./api";

export function Account() {
  const session = useSession();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!API)
    return (
      <main className="editor">
        <p className="empty">حسابات المعلمين لم تُفعَّل بعد.</p>
        <a className="button" href="#/">العودة للرئيسية</a>
      </main>
    );

  if (session)
    return (
      <main className="editor narrow">
        <h1>حسابي</h1>
        <section className="card">
          <h2>{session.user.name}</h2>
          <p className="muted">{session.user.email}</p>
          <div className="row">
            <a className="button primary" href="#/">دروسي</a>
            <button
              type="button"
              onClick={() => {
                void api("/auth/logout", { method: "POST" }).catch(() => {});
                setSession(null);
              }}
            >
              تسجيل الخروج
            </button>
          </div>
        </section>
        <p className="muted">على جهاز مشترك، سجّل الخروج بعد الحصة. الدروس المحفوظة على الجهاز تبقى عليه حتى تحذفها.</p>
      </main>
    );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<Session>(`/auth/${mode}`, { method: "POST", body: { name, email, password } });
      setPassword("");
      setSession(result);
      location.hash = "#/";
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="editor narrow">
      <h1>{mode === "login" ? "دخول المعلم" : "حساب معلم جديد"}</h1>
      <form className="card" onSubmit={submit}>
        {mode === "register" && (
          <label>
            اسمك (يظهر مع دروسك المنشورة في المكتبة)
            <input required minLength={2} maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          البريد الإلكتروني
          <input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          كلمة المرور
          <input
            required
            type="password"
            minLength={8}
            maxLength={128}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="errors" role="alert">{error}</p>}
        <div className="row">
          <button className="primary" disabled={busy}>{mode === "login" ? "دخول" : "إنشاء الحساب"}</button>
          <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
            {mode === "login" ? "ليس لدي حساب" : "لدي حساب"}
          </button>
        </div>
      </form>
      <p className="muted">لا تتوفر استعادة كلمة المرور حاليًا، فاحتفظ بها.</p>
    </main>
  );
}
