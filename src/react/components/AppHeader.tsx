import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DownloadDetectionToggle, type DownloadDetectionController } from "../../features/download-detection/DownloadDetection";
import { changeLocale, localeOptions, type AppLocale } from "../i18n";

type AppTheme = "light" | "dark";

const THEME_STORAGE_KEY = "gongmiri.theme";

const getInitialTheme = (): AppTheme => {
  if (typeof window === "undefined") return "light";
  const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

type HeaderProps = {
  children: ReactNode;
  onOpenFile?: () => void;
  downloadDetection: DownloadDetectionController;
};

export default function AppHeader({ children, downloadDetection, onOpenFile }: HeaderProps) {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useState<AppTheme>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  return (
    <header
      className={`react-header${children ? " has-dataset-controls" : ""}`}
    >
      <div className="react-header__identity">
        <div>
          <p className="react-eyebrow">
            {t("app.name")} · {t("app.tagline")}
          </p>
          <h1>{t("app.title")}</h1>
        </div>
        {onOpenFile && (
          <button type="button" className="react-open-zip" onClick={onOpenFile}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 18V5h7l2 2h8v3M3 19l3-8h16l-3 8H3Z" />
            </svg>
            {t("app.analyzeAnother")}
          </button>
        )}
      </div>
      <div className="react-header__actions">
        {children}
        <div className="react-header__preferences">
          <DownloadDetectionToggle detection={downloadDetection} />
          <button
            type="button"
            className="react-icon-button react-theme-toggle"
            aria-label={t(theme === "light" ? "app.switchToDark" : "app.switchToLight")}
            title={t(theme === "light" ? "app.switchToDark" : "app.switchToLight")}
            onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
          >
            {theme === "light" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.4 15.3A8.5 8.5 0 0 1 8.7 3.6 8.5 8.5 0 1 0 20.4 15.3Z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            )}
          </button>
          <label className="react-language">
            <span>{t("app.language")}</span>
            <select
              value={i18n.language}
              onChange={(event) =>
                void changeLocale(event.target.value as AppLocale)
              }
            >
              {localeOptions.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </header>
  );
}
