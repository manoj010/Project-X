import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { ChevronUp, LogOut, Settings as SettingsIcon } from 'lucide-react'

type Props = { user: User; settingsActive: boolean; loggingOut: boolean; onSettings: () => void; onLogout: () => Promise<void> }

export function UserMenu({ user, settingsActive, loggingOut, onSettings, onLogout }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const name: string = user.user_metadata?.full_name || 'Developer'
  const initials = (user.user_metadata?.full_name || user.email || 'PX').split(/\s|@/).filter(Boolean).slice(0, 2).map((part: string) => part[0].toUpperCase()).join('')

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    window.addEventListener('pointerdown', outside); window.addEventListener('keydown', escape)
    return () => { window.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', escape) }
  }, [open])

  return <div className="user-menu" ref={root} onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    {open && <div className="user-popover">
      <div className="user-popover-head"><strong>{name}</strong><small>{user.email}</small></div>
      <button className={settingsActive ? 'active' : ''} onClick={() => { setOpen(false); onSettings() }}><SettingsIcon size={16}/>Settings</button>
      <button onClick={() => { setOpen(false); void onLogout() }} disabled={loggingOut}><LogOut size={16}/>{loggingOut ? 'Signing out…' : 'Sign out'}</button>
    </div>}
    <button ref={trigger} className={`user-card ${open || settingsActive ? 'active' : ''}`} onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label="Account menu"><span className="avatar">{initials}</span><span className="user-details"><strong>{name}</strong><small>{user.email}</small></span><ChevronUp size={15}/></button>
  </div>
}
