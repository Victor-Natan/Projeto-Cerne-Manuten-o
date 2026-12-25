"use client";

import { useEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

const storageKey = "maintenance-app-theme";
const themeChangedEvent = "maintenance-app-theme-changed";

function subscribe(listener: () => void) {
  window.addEventListener(themeChangedEvent, listener);
  return () => window.removeEventListener(themeChangedEvent, listener);
}

function getThemeSnapshot(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getServerThemeSnapshot(): Theme {
  return "light";
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event(themeChangedEvent));
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribe,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  useEffect(() => {
    let savedTheme: Theme = "light";
    try {
      savedTheme =
        window.localStorage.getItem(storageKey) === "dark" ? "dark" : "light";
    } catch (error) {
      console.error("Could not load the saved display theme.", error);
    }
    applyTheme(savedTheme);
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    try {
      window.localStorage.setItem(storageKey, nextTheme);
    } catch (error) {
      console.error("Could not save the display theme.", error);
    }
  }

  const nextLabel = theme === "dark" ? "claro" : "escuro";

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Ativar modo ${nextLabel}`}
      aria-pressed={theme === "dark"}
      onClick={toggleTheme}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {theme === "dark" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
          </>
        ) : (
          <path d="M20.8 13.2A8.5 8.5 0 0 1 10.8 3.2 8.7 8.7 0 1 0 20.8 13.2Z" />
        )}
      </svg>
      <span>{theme === "dark" ? "Claro" : "Escuro"}</span>
    </button>
  );
}
