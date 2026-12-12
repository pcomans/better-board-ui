import { Monitor, Moon, Sun } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { setTheme, themeOf, themes } from './theme.ts'

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'secondary' | 'primary' | 'danger' | 'quiet'
  size?: 'small' | 'regular'
}

export function Button({ variant = 'secondary', size = 'small', type = 'button', className, ...props }: ButtonProps) {
  return <button type={type} className={['act', variant, size, className].filter(Boolean).join(' ')} {...props}/>
}

export function Badge({ className, ...props }: ComponentProps<'span'>) {
  return <span className={className ? 'badge ' + className : 'badge'} {...props}/>
}

export function FilterTab({ count, partial, children, ...props }: ComponentProps<'button'> & {count: string | number; partial?: boolean}) {
  return <button type="button" className="filter-tab" {...props}>
    {children}
    <Badge title={partial ? 'Loaded so far' : undefined}>{count}</Badge>
  </button>
}

const appearance = {
  system: { icon: Monitor, label: 'Follow system' },
  light: { icon: Sun, label: 'Light' },
  dark: { icon: Moon, label: 'Dark' },
}

export function ThemeSwitcher() {
  const [value, select] = useState(() => themeOf(document.documentElement.dataset.theme ?? null))
  return <div className="theme-switcher" role="radiogroup" aria-label="Appearance">
    {themes.map(theme => {
      const { icon: Icon, label } = appearance[theme]
      return <label key={theme} title={label}>
        <input type="radio" name="appearance" aria-label={label} value={theme}
          checked={theme === value} onChange={() => { setTheme(theme); select(theme) }}/>
        <Icon size={15} aria-hidden="true"/>
      </label>
    })}
  </div>
}
