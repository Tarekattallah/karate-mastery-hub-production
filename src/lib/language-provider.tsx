"use client";

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";

export type Language = "ar" | "en";

type LanguageProviderProps = {
  children: ReactNode;
  defaultLanguage?: Language;
  storageKey?: string;
};

type LanguageProviderState = {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  isRtl: boolean;
};

const LanguageProviderContext = createContext<LanguageProviderState | undefined>(undefined);

function getStoredLanguage(storageKey: string, defaultLanguage: Language): Language {
  if (typeof window === "undefined") return defaultLanguage;
  const stored = localStorage.getItem(storageKey);
  if (stored === "ar" || stored === "en") return stored;
  return defaultLanguage;
}

export function LanguageProvider({
  children,
  defaultLanguage = "en",
  storageKey = "ekf-language",
}: LanguageProviderProps) {
  const [language, setLanguageState] = useState<Language>(() =>
    getStoredLanguage(storageKey, defaultLanguage)
  );

  const setLanguage = useCallback(
    (newLang: Language) => {
      setLanguageState(newLang);
      localStorage.setItem(storageKey, newLang);
    },
    [storageKey]
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(language === "ar" ? "en" : "ar");
  }, [language, setLanguage]);

  const isRtl = language === "ar";

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("lang", language);
    root.setAttribute("dir", isRtl ? "rtl" : "ltr");
    root.classList.remove("lang-ar", "lang-en");
    root.classList.add(`lang-${language}`);
  }, [language, isRtl]);

  return (
    <LanguageProviderContext.Provider
      value={{ language, setLanguage, toggleLanguage, isRtl }}
    >
      {children}
    </LanguageProviderContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageProviderContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
