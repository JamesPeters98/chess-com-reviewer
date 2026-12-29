import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, ChevronRight, FileUp, LoaderCircle, Plus, Search, Trash2, X } from 'lucide-react'
import { sample, timeControl } from './game.ts'
import { describeResult, fetchArchive, readSetting, writeSetting, type OnlineGame, type Saved, type Settings } from './library.ts'

type OpenGame = (pgn: string, user?: string) => void

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} onCancel={close} aria-label={title} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="dialog-body">
      <header><h2>{title}</h2><button className="icon-button" aria-label="Close" onClick={close}><X /></button></header>
      {children}
    </div>
  </dialog>
}

export function ImportGame({ open }: { open: OpenGame }) {
  const [tab, setTab] = useState('Chess.com')
  const [user, setUser] = useState(readSetting('username') || '')
  const [months, setMonths] = useState<string[]>([])
  const [month, setMonth] = useState('')
  const [games, setGames] = useState<OnlineGame[]>([])
  const [pgn, setPgn] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function reset() {
    request.current?.abort()
    setError('')
    setBusy(false)
    setGames([])
    setMonths([])
  }

  async function search(date?: string) {
    request.current?.abort()
    const { signal } = request.current = new AbortController()
    const username = user.trim()
    setBusy(true)
    setError('')
    setGames([])
    try {
      if (!date) {
        const { archives } = await fetchArchive<{ archives: string[] }>(username, 'archives', signal)
        const dates = archives.map(url => url.slice(-7)).filter(d => /^\d{4}\/\d{2}$/.test(d)).sort().reverse()
        if (!dates.length) throw new Error('No public games were found for this player.')
        writeSetting('username', username)
        setMonths(dates)
        date = dates[0]
      }
      setMonth(date)
      const { games } = await fetchArchive<{ games: OnlineGame[] }>(username, date, signal)
      const standard = games.filter(g => g.rules === 'chess' && g.pgn).sort((a, b) => b.end_time - a.end_time)
      if (!standard.length) throw new Error('No standard games this month. Try another month.')
      setGames(standard)
    } catch (e) {
      if (!signal.aborted) setError(e instanceof TypeError ? 'Unable to reach Chess.com. Check your connection or import a PGN.' : (e as Error).message)
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }

  function start(text: string, username?: string) {
    try { open(text, username) } catch (e) { setError((e as Error).message) }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (tab === 'PGN') start(pgn)
    else void search()
  }

  return <>
    <div className="segmented">{['Chess.com', 'PGN'].map(t =>
      <button key={t} aria-pressed={tab === t} onClick={() => { reset(); setTab(t) }}>{t}</button>)}</div>
    <form onSubmit={submit}>
      {tab === 'Chess.com' ? <>
        <label htmlFor="username">Chess.com username</label>
        <div className="input-line">
          <input id="username" value={user} placeholder="Enter username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            required onChange={e => { reset(); setUser(e.target.value) }} />
          <button className="primary" disabled={busy || !user.trim()}><Search size={18} />Find</button>
        </div>
        {!months.length && !busy && <p className="muted">Find completed public games. No Chess.com sign-in needed.</p>}
        {months.length > 0 && <div className="month">
          <span>{busy ? 'Fetching games…' : games.length + ' games'}</span>
          <select value={month} aria-label="Game month" onChange={e => search(e.target.value)}>
            {months.map(m => <option value={m} key={m}>{new Date(m.replace('/', '-') + '-01T12:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</option>)}
          </select>
        </div>}
        {busy && <LoaderCircle className="spin" aria-label="Loading games" />}
      </> : <>
        <label htmlFor="pgn">Paste a game or open a PGN file</label>
        <textarea id="pgn" value={pgn} required placeholder="1. e4 e5 2. Nf3 Nc6 …" rows={6} onChange={e => { setError(''); setPgn(e.target.value) }} />
        <div className="input-line">
          <label className="secondary file"><FileUp size={18} />Open file<input type="file" accept=".pgn,.txt,text/plain,application/x-chess-pgn" onChange={async e => {
            const file = e.target.files?.[0]
            if (!file) return
            if (file.size > 500000) return setError('Choose one PGN file under 500 KB.')
            try { setPgn(await file.text()); setError('') } catch { setError('Could not open this file.') }
          }} /></label>
          <button className="primary" disabled={!pgn.trim()}>Review game<ChevronRight size={17} /></button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </form>
    <div className="game-list">
      {games.map((g, i) => {
        const white = g.white.username.toLowerCase() === user.trim().toLowerCase()
        const rival = white ? g.black : g.white
        const result = (white ? g.white : g.black).result === 'win' ? 'Won' : rival.result === 'win' ? 'Lost' : 'Draw'
        return <button className="game" key={i} onClick={() => start(g.pgn, user.trim())}>
          <span className={'result ' + result}>{result}</span>
          <span><strong>vs {rival.username} ({rival.rating})</strong>
          <small>{new Date(g.end_time * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {white ? 'White' : 'Black'} · {timeControl(g.time_control) || 'Daily'}</small></span>
          <ChevronRight size={17} />
        </button>
      })}
    </div>
  </>
}

export function Library({ items, open, remove, add }: { items: Saved[]; open: OpenGame; remove: (item: Saved) => void; add: () => void }) {
  const [deleting, setDeleting] = useState<Saved>()
  return <>
    <p className="muted">Your reviews are saved in this browser on this device.</p>
    <button className="primary wide" onClick={add}><Plus size={18} />Import game</button>
    <div className="game-list">
      {items.map((g, i) => <div key={i} className="saved-game">
        {deleting === g ? <>
          <strong>Remove this review?</strong><button className="secondary" onClick={() => setDeleting(undefined)}>Cancel</button>
          <button className="secondary danger" onClick={() => { remove(g); setDeleting(undefined) }}>Remove</button>
        </> : <>
          <button className="game" onClick={() => open(g.pgn)}>
            <span><strong>{g.players.w.name} vs {g.players.b.name}</strong>
            <small>{[g.date, g.time, describeResult(g.result)].filter(Boolean).join(' · ')}</small>
            {g.accuracy && <small>Accuracy · {g.accuracy.w}% / {g.accuracy.b}%</small>}</span>
          </button>
          <button className="icon-button" aria-label="Remove game" onClick={() => setDeleting(g)}><Trash2 size={18} /></button>
        </>}
      </div>)}
      <button className="game" onClick={() => open(sample)}>
        <span><strong>AmberFox vs NightOwl</strong><small>Sample game · Italian Game · 10 min</small></span><ChevronRight size={18} />
      </button>
    </div>
  </>
}

export function Preferences({ settings, change }: { settings: Settings; change: (settings: Settings) => void }) {
  return <div className="prefs">
    <div><h3>Board colour</h3><div className="swatches">
      {(['green', 'blue', 'wood'] as const).map(theme => <button className={'swatch ' + theme} aria-label={theme + ' board'}
        key={theme} aria-pressed={settings.theme === theme} onClick={() => change({ ...settings, theme })}>
        {theme === settings.theme && <Check />}</button>)}
    </div></div>
    <label>Board coordinates<input type="checkbox" checked={settings.coordinates} onChange={e => change({ ...settings, coordinates: e.target.checked })} /></label>
    <label>Engine depth<select value={settings.depth} onChange={e => change({ ...settings, depth: Number(e.target.value) })}>
      <option value={10}>10 · Quick</option><option value={12}>12 · Standard</option><option value={15}>15 · Deep</option>
    </select></label>
    <p className="muted">Stockfish 19 Lite analyses moves on this device. Higher depths take longer and use more battery. Changing depth restarts the review.</p>
    <p className="muted">On iPhone, use Safari’s Share menu and choose Add to Home Screen.</p>
    <footer><a href="https://github.com/JamesPeters98/chess-com-reviewer" target="_blank" rel="noopener noreferrer">GitHub</a><a href="/source/NOTICE.txt">Open-source licences</a></footer>
  </div>
}
