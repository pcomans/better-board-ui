import { preference, savePreference } from './preferences.ts'

export const themes = ['system', 'light', 'dark'] as const
export type Theme = typeof themes[number]
const key = 'board.theme'

export function themeOf(value: string | null): Theme {
  return value === 'dark' || value === 'light' ? value : 'system'
}

export function initializeTheme() {
  document.documentElement.dataset.theme = preference('theme', key, themeOf) ?? 'system'
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  savePreference('theme', key, theme)
}
