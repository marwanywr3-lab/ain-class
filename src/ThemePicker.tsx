import { useState } from "react";
import { loadTheme, PRESETS, readable, saveTheme, type Theme } from "./theme";

export function ThemePicker() {
  const [theme, setTheme] = useState(loadTheme);
  const choose = (next: Theme) => {
    setTheme(next);
    saveTheme(next);
  };

  return (
    <details className="theme">
      <summary>
        <span className="swatch" style={{ background: `linear-gradient(90deg, ${theme.primary} 50%, ${theme.accent} 50%)` }} />
        الألوان
      </summary>
      <div className="theme-panel">
        <strong>ألوان جاهزة</strong>
        <div className="theme-presets">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              aria-pressed={theme.primary === preset.primary && theme.accent === preset.accent}
              onClick={() => choose({ primary: preset.primary, accent: preset.accent })}
            >
              <span className="swatch" style={{ background: `linear-gradient(90deg, ${preset.primary} 50%, ${preset.accent} 50%)` }} />
              {preset.name}
            </button>
          ))}
        </div>
        <strong>ألوان مدرستك</strong>
        <div className="theme-custom">
          <label>
            الأساسي والفريق الأول
            <input type="color" value={theme.primary} onChange={(e) => choose({ ...theme, primary: readable(e.target.value) })} />
          </label>
          <label>
            الفريق الثاني
            <input type="color" value={theme.accent} onChange={(e) => choose({ ...theme, accent: readable(e.target.value) })} />
          </label>
        </div>
        <small>تُغمَّق الألوان الفاتحة تلقائيًا لتبقى الكتابة واضحة.</small>
        {theme.primary === theme.accent && <small role="alert">اختر لونين مختلفين حتى يتميّز الفريقان.</small>}
      </div>
    </details>
  );
}
