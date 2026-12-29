import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChartNoAxesCombined, History, Plus, Settings2 } from 'lucide-react'
import type { Color } from 'chess.js'
import { Dialog, ImportGame, Library, Preferences } from './Dialogs.tsx'
import { Review } from './Review.tsx'
import { parseGame, sample, type Game, type Openings } from './game.ts'
import { defaultSettings, entry, loadLibrary, readSetting, saveLibrary, writeSetting, type Saved, type Settings } from './library.ts'
import './style.css'

type Modal = 'Import game' | 'My games' | 'Settings'
type Session = { game: Game; orientation: Color; id: number }

function App({ openings, stored }: { openings: Openings; stored: Saved[] }) {
  const [modal, setModal] = useState<Modal>()
  const [settings, setSettings] = useState<Settings>(() => {
    try { return { ...defaultSettings, ...JSON.parse(readSetting('settings') || '{}') } }
    catch { return defaultSettings }
  })
  const [library, setLibrary] = useState(stored)
  const [warning, setWarning] = useState(false)
  const [session, setSession] = useState<Session>(() => {
    const last = readSetting('sample') === 'true' ? undefined : library[0]
    return { game: parseGame(last?.pgn || sample, openings), orientation: last?.orientation || 'w', id: 0 }
  })
  const { game, orientation } = session
  useEffect(() => {
    if (library !== stored) saveLibrary(library).catch(() => setWarning(true))
  }, [library, stored])

  function open(pgn: string, username?: string) {
    const game = parseGame(pgn, openings)
    const existing = library.find(s => s.pgn === game.pgn)
    const side = username ? game.players.b.name.toLowerCase() === username.toLowerCase() ? 'b' : 'w' : existing?.orientation || 'w'
    if (!game.demo) {
      const item = existing || entry(game, side, settings.depth)
      setLibrary([{ ...item, orientation: side }, ...library.filter(s => s !== existing)])
    }
    writeSetting('sample', String(game.demo))
    setSession({ game, orientation: side, id: session.id + 1 })
    setModal(undefined)
    window.scrollTo(0, 0)
  }
  function remove(item: Saved) {
    if (item.pgn === game.pgn) open(sample)
    setLibrary(library.filter(s => s !== item))
  }

  return <>
    <header className="navbar"><div>
      <button className="brand" aria-label="Aftermove home" onClick={() => { setModal(undefined); window.scrollTo(0, 0) }}>
        <img src="/mark.svg" alt="" />Aftermove
      </button>
      <nav>
        <button aria-current="page" onClick={() => window.scrollTo(0, 0)}><ChartNoAxesCombined />Review</button>
        <button onClick={() => setModal('My games')} aria-label="My games"><History /><span>My games</span></button>
      </nav>
      <button className="icon-button" aria-label="Settings" onClick={() => setModal('Settings')}><Settings2 /></button>
      <button className="primary" aria-label="Import game" onClick={() => setModal('Import game')}><Plus /><span>Import<span className="full"> game</span></span></button>
    </div></header>
    {warning && <p role="alert">Couldn’t save to this browser. Download your PGN to keep a copy.</p>}
    <Review key={session.id + '-' + settings.depth} game={game} settings={settings} paused={!!modal} orientation={orientation}
      saved={library.find(s => s.pgn === game.pgn)}
      onComplete={(scores, accuracy) => setLibrary(previous => previous.map(s => s.pgn === game.pgn ? { ...s, scores, accuracy, depth: settings.depth } : s))} />
    {modal && <Dialog key={modal} title={modal} close={() => setModal(undefined)}>
      {modal === 'Import game' && <ImportGame open={open} />}
      {modal === 'My games' && <Library items={library} open={open} remove={remove} add={() => setModal('Import game')} />}
      {modal === 'Settings' && <Preferences settings={settings} change={prefs => { setSettings(prefs); writeSetting('settings', JSON.stringify(prefs)) }} />}
    </Dialog>}
  </>
}

async function start() {
  const [openings, stored] = await Promise.all([
    fetch('/openings.json').then(res => res.json()).catch(() => ({})),
    loadLibrary().catch(() => []),
  ])
  createRoot(document.getElementById('root')!).render(<App openings={openings} stored={stored} />)
}
void start()
