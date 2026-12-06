import { createContext, type ReactNode, useContext } from "react"

import type { TTheme, TThemePreference } from "./types"
import { usePreferredTheme } from "./usePreferredTheme"

import "./theme.css"

// NOTE: 外部公開してはいけない
const ThemeContext = createContext<
  | {
      theme: TTheme
      themePreference: TThemePreference
      toggleTheme: () => void
      changeTheme: (theme: TThemePreference) => void
    }
  | undefined
>(undefined)

interface ThemeProviderProps {
  children: ReactNode
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const { theme, themePreference, toggleTheme, changeTheme } = usePreferredTheme()

  return (
    <ThemeContext.Provider value={{ theme, themePreference, toggleTheme, changeTheme }}>
      <Theme appearance={theme}>{children}</Theme>
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error("useChangeTheme must be used within ThemeProvider")
  }
  return ctx
}

export function Theme({ appearance, children }: { appearance?: TTheme; children: ReactNode }) {
  return <div className={`burneto-theme ${appearance ?? ""}`}>{children}</div>
}
