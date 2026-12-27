import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";

/** The themes in index.css, by their `data-theme` value. */
export const THEME_IDS = ["novus", "light", "dark"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const THEME_KEY = "novus.theme";

export function isThemeId(value: unknown): value is ThemeId {
  return THEME_IDS.some((id) => id === value);
}

/** The saved theme, or the one matching the system when none is saved.
 *  The boot script in index.html makes the same choice before first paint. */
function readTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (isThemeId(stored)) return stored;
  } catch {
    // Storage can be unavailable; fall back to the system preference.
  }
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "novus";
}

type ThemeContext = {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
};

const themeContext = createContext<ThemeContext | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(readTheme);

  // A layout effect, so the page recolors in the same frame as the controls.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // The choice still applies for this session.
    }
    // Electron paints its own window buttons, so it needs the theme too.
    void window.electronAPI?.setTheme?.(theme);
  }, [theme]);

  // Other tabs on the same origin follow a theme change.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY && isThemeId(event.newValue)) {
        setTheme(event.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <themeContext.Provider value={{ theme, setTheme }}>
      {children}
    </themeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(themeContext);

  if (!context) {
    throw new Error("useTheme must be used within its provider");
  }

  return context;
}
