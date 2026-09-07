import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { ArrowUpRight, Code2, KeyRound, Layers } from 'lucide-react'
import { initializeAuth, supabase } from './supabase'
import { Workspace } from './Workspace'
import './App.css'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUser(session?.user ?? null)
    })
    initializeAuth().then(result => { if (active) setUser(result) })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to restore your session.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  async function login(provider: 'google' | 'github') {
    if (!supabase || busy) return
    setError(''); setBusy(provider)
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: {
        redirectTo: `${location.origin}/auth/callback`,
        ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
      } })
      if (error) throw error
    } catch { setError('Unable to start sign-in. Please try again or choose the other provider.') }
    finally { setBusy(null) }
  }

  async function logout() {
    if (!supabase) return
    setBusy('logout'); setError('')
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      setUser(null)
    } catch { setError('Unable to sign out. Check your connection and try again.') }
    finally { setBusy(null) }
  }

  if (loading) return <div className="loading-screen"><span className="brand-icon"><Layers size={21}/></span><p>Opening your space…</p></div>
  if (user) return <Workspace user={user} onLogout={logout} loggingOut={busy === 'logout'} />

  return <div className="auth-shell">
    <aside className="auth-story">
      <a className="brand" href="/"><span className="brand-icon"><Layers size={21}/></span> Project<span className="brand-x">X</span></a>
      <div className="story-content">
        <div className="eyebrow"><span/> A LITTLE SPACE FOR YOUR BIG IDEAS</div>
        <h1>Your next idea.<br/>Already <em>saved.</em></h1>
        <p>A home for the notes, snippets, and little things<br/> you’ll thank yourself for keeping.</p>
        <div className="code-preview" aria-label="Illustrative code snippet">
          <div className="preview-header"><span><Code2 size={16}/> A snippet worth keeping</span><span>TS</span></div>
          <pre><span className="muted">{'// Less searching. More building.\n'}</span><span className="purple">const</span>{' workspace = {\n  notes: '}<span className="green">'a spark of an idea'</span>{',\n  snippets: '}<span className="green">'your next shortcut'</span>{',\n  secrets: '}<span className="green">'a place of their own'</span>{'\n};'}</pre>
        </div>
      </div>
      <footer>MADE FOR THE WAY DEVELOPERS THINK.<span>⌘</span></footer>
    </aside>
    <main className="auth-main">
      <section className="login-card">
        <span className="section-icon"><Layers size={25}/></span>
        <div className="eyebrow">LESS CLUTTER. MORE CLARITY.</div>
        <h2>Welcome to your space.</h2>
        <p>Goodbye, scattered text files.<br/>Keep your next great idea close.</p>
        <div className="providers">
          <button className="google" onClick={() => login('google')} disabled={!supabase || Boolean(busy)}><span className="google-g">G</span>{busy === 'google' ? 'Connecting…' : 'Continue with Google'}<ArrowUpRight size={17}/></button>
          <button onClick={() => login('github')} disabled={!supabase || Boolean(busy)}><Code2 size={20}/>{busy === 'github' ? 'Connecting…' : 'Continue with GitHub'}<ArrowUpRight size={17}/></button>
        </div>
        <p className="signup-note">New here? Your account is created when you sign in.</p>
        {!supabase && <p className="setup">Connect this workspace to Supabase to enable sign-in.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="card-footer"><KeyRound size={14}/> One less password to remember.</div>
      </section>
      <footer>YOUR PERSONAL WORKSPACE <span>PROJECT X · 2026</span></footer>
    </main>
  </div>
}
