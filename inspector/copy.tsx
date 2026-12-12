import { Link2 } from 'lucide-react'
import { toast } from './chrome.ts'
import { threadLink } from './nav.tsx'
import { boardReference, type ThreadDestination } from './references.ts'
import { Menu, MenuItem } from './ui.tsx'

export async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast(`Copied ${what}`)
  } catch {
    toast(`Couldn't copy ${what}`)
  }
}

export function CopyItems({ to }: { to: ThreadDestination }) {
  const kind = to.message ? 'message' : 'thread'
  return <>
    <MenuItem onClick={() => copy(threadLink(to), kind + ' link')}>Copy {kind} link</MenuItem>
    <MenuItem onClick={() => copy(boardReference(to), kind + ' reference')}>Copy {kind} reference</MenuItem>
  </>
}

export function CopyMenu({ to, onOpenChange }: { to: ThreadDestination; onOpenChange?: (open: boolean) => void }) {
  return (
    <Menu trigger={<Link2 size={15} strokeWidth={1.75} />} title={to.message ? 'Copy message link or reference' : 'Copy thread link or reference'} onOpenChange={onOpenChange}>
      <CopyItems to={to} />
    </Menu>
  )
}
