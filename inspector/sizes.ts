// Modified for the desktop Board inspector.
import { useRef, useState } from 'react'
import { preference, savePreference } from './preferences.ts'

// The sizes you drag, remembered: the sidebar's width and whether it's put away, and the width of the
// thread beside a view.

function widthOf(raw: string): number {
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) throw Error('Invalid stored width')
  return value
}

const SIDEBAR = { min: 180, max: 400, collapse: 150, key: 'board.sidebar-width', collapsedKey: 'board.sidebar-collapsed' }
const PANE = { min: 320, key: 'board.pane-width' }

export function useSidebar() {
  const [width, setWidth] = useState(() => Math.min(SIDEBAR.max, Math.max(SIDEBAR.min,
    preference('sidebarWidth', SIDEBAR.key, widthOf) ?? Math.min(innerWidth * .16, 227))))
  const [collapsed, setCollapsed] = useState(() =>
    preference('sidebarCollapsed', SIDEBAR.collapsedKey, raw => raw === '1') ?? false)
  // The release reads the latest position, which may not have rendered yet.
  const [dragging, setDragging] = useState<number | null>(null)
  const latest = useRef<number | null>(null)
  const collapse = (value: boolean) => {
    setCollapsed(value)
    savePreference('sidebarCollapsed', SIDEBAR.collapsedKey, value)
  }
  const commit = (next: number) => {
    setWidth(next)
    savePreference('sidebarWidth', SIDEBAR.key, next)
  }
  return {
    width: dragging ?? width,
    collapsed,
    collapse,
    /** Dragged under the minimum it fades; let go below the threshold and it collapses. */
    fade: dragging !== null && dragging < SIDEBAR.min ? Math.max(0.25, (dragging - 60) / (SIDEBAR.min - 60)) : 1,
    drag: (x: number) => {
      const left = document.querySelector('.shell')!.getBoundingClientRect().left
      latest.current = Math.min(SIDEBAR.max, Math.max(60, x - left))
      setDragging(latest.current)
    },
    done: () => {
      const at = latest.current
      latest.current = null
      setDragging(null)
      if (at === null) return
      if (at < SIDEBAR.collapse) collapse(true)
      else commit(Math.max(SIDEBAR.min, at))
    },
    step: (delta: number) => commit(Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, width + delta))),
  }
}

export function usePane() {
  const clamp = (value: number) => Math.min(Math.max(PANE.min, innerWidth * 0.7), Math.max(PANE.min, value))
  const [width, setWidth] = useState(() => preference('paneWidth', PANE.key, widthOf) ?? Math.min(735, innerWidth * .46))
  const [dragging, setDragging] = useState<number | null>(null)
  const latest = useRef<number | null>(null)
  const commit = (next: number) => {
    setWidth(next)
    savePreference('paneWidth', PANE.key, next)
  }
  return {
    width: clamp(dragging ?? width),
    drag: (x: number) => {
      latest.current = clamp(document.querySelector('.shell')!.getBoundingClientRect().right - x)
      setDragging(latest.current)
    },
    done: () => {
      const at = latest.current
      latest.current = null
      setDragging(null)
      if (at !== null) commit(at)
    },
    step: (delta: number) => commit(clamp(width - delta)),
  }
}
