export const themes = ['system', 'light', 'dark'] as const
export type Theme = typeof themes[number]
const key = 'board.theme'

export function themeOf(value: string | null): Theme {
  return value === 'dark' || value === 'light' ? value : 'system'
}

export function initializeTheme() {
  let theme: Theme = 'system'
  try { theme = themeOf(localStorage.getItem(key)) } catch { /* Storage may be disabled. */ }
  document.documentElement.dataset.theme = theme
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try { localStorage.setItem(key, theme) } catch { /* Keep the in-memory choice. */ }
}
