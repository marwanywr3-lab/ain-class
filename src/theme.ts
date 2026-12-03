export interface Theme {
  primary: string;
  accent: string;
}

export const PRESETS: (Theme & { name: string })[] = [
  { name: "كحلي وأزرق سماوي", primary: "#0b2545", accent: "#2f80ed" },
  { name: "أزرق وبرتقالي", primary: "#00356b", accent: "#fb5100" },
  { name: "بنفسجي ووردي", primary: "#6b2c91", accent: "#d6336c" },
  { name: "فيروزي ووردي", primary: "#0b6e75", accent: "#c93d72" },
  { name: "بنفسجي وفيروزي", primary: "#4c2a85", accent: "#0f8b8d" },
  { name: "أخضر وذهبي", primary: "#14603a", accent: "#a8760b" },
  { name: "كحلي وأحمر", primary: "#16294d", accent: "#c0262c" },
];

const KEY = "ain-class-theme-v1";
const HEX = /^#[0-9a-f]{6}$/i;

// White text sits on both colors, so light picks are darkened until it stays legible.
export function readable(hex: string): string {
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const contrastWithWhite = () => {
    const [r, g, b] = rgb.map((value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
  };
  while (contrastWithWhite() < 3) rgb = rgb.map((value) => Math.floor(value * 0.92));
  return "#" + rgb.map((value) => value.toString(16).padStart(2, "0")).join("");
}

export function loadTheme(): Theme {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Theme> | null;
    if (stored && HEX.test(stored.primary ?? "") && HEX.test(stored.accent ?? ""))
      return { primary: readable(stored.primary!), accent: readable(stored.accent!) };
  } catch {}
  return { primary: PRESETS[0]!.primary, accent: PRESETS[0]!.accent };
}

export function applyTheme(theme: Theme) {
  document.documentElement.style.setProperty("--primary", theme.primary);
  document.documentElement.style.setProperty("--accent", theme.accent);
}

export function saveTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, JSON.stringify(theme));
  } catch {}
}
