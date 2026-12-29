import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ArrowDownUp, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Download, Lightbulb, Pause, Play, Undo2, X } from 'lucide-react'
import type { Color, Move } from 'chess.js'
import { Board } from './Board.tsx'
import { Feedback, GameHeading, Graph, Line, Moves, ScoreChip, Summary, Tabs, PhoneTabs, type PhoneTab } from './Panel.tsx'
import { analyse, type Score } from './engine.ts'
import { useVariationScore } from './useVariationScore.ts'
import { accuracy, grade, sideName } from './scoring.ts'
import { makeLine, notation, position, type Game } from './game.ts'
import type { Saved, Settings } from './library.ts'
import sampleScores from './sample.json'

const compact = window.matchMedia('(max-width: 900px), (max-width: 1024px) and (max-height: 540px)')
function subscribeLayout(change: () => void) {
  compact.addEventListener('change', change)
  return () => compact.removeEventListener('change', change)
}

type Study = { mode: 'retry' | 'line' | 'explore'; moves: Move[]; base: number; step: number; hint?: boolean; wrong?: boolean }

type Props = {
  game: Game
  settings: Settings
  saved?: Saved
  orientation: Color
  paused: boolean
  onComplete: (scores: Score[], accuracy: Record<Color, string>) => void
}

export function Review({ game, settings, saved, orientation: initial, paused, onComplete }: Props) {
  const total = game.moves.length
  const [index, setIndex] = useState(game.demo ? 21 : 1)
  const [orientation, setOrientation] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [summary, setSummary] = useState(false)
  const phone = useSyncExternalStore(subscribeLayout, () => compact.matches)
  const [tab, setTab] = useState<PhoneTab>('Coach')
  const [expanded, setExpanded] = useState(false)
  const [study, setStudy] = useState<Study>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [scores, setScores] = useState<Score[]>(() =>
    game.demo && settings.depth === 12 ? sampleScores : saved?.depth === settings.depth && saved.scores ? saved.scores : [])
  const done = scores.length > total
  const grades = useMemo(() => scores.slice(1).map((_, i) => grade(game, i + 1, scores)), [game, scores])

  useEffect(() => {
    if (done) return
    const fail = () => setFailed(true)
    try {
      return analyse(game, settings.depth, result => {
        setScores(result)
        if (result.length > total && !game.demo) {
          const all = game.moves.map((_, i) => grade(game, i + 1, result))
          onComplete(result, { w: accuracy(game, all, 'w'), b: accuracy(game, all, 'b') })
        }
      }, fail)
    } catch { fail() }
  }, [attempt, game, settings.depth, done])

  const isLine = study?.mode === 'line'
  const current = isLine ? study.step : index
  const end = isLine ? study.moves.length : total

  function showCoach() {
    setTab('Coach')
    setExpanded(false)
  }

  function jump(i: number) {
    setStudy(undefined)
    setPlaying(false)
    setIndex(Math.max(0, Math.min(total, i)))
  }
  function chooseMove(i: number) {
    jump(i)
    showCoach()
  }
  function navigate(to: number) {
    setPlaying(false)
    if (isLine) setStudy({ ...study, step: Math.max(0, Math.min(to, end)) })
    else jump(to)
  }
  function togglePlay() {
    if (current === end) navigate(0)
    if (!isLine) setStudy(undefined)
    setPlaying(!playing)
  }

  useEffect(() => {
    if (paused || current >= end) setPlaying(false)
    else if (playing) {
      const id = window.setTimeout(() => {
        if (isLine) setStudy({ ...study, step: current + 1 })
        else setIndex(current + 1)
      }, 1150)
      return () => clearTimeout(id)
    }
  }, [playing, paused, current, end, study])
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (paused || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowRight') navigate(current + 1)
      else if (e.key === 'ArrowLeft') navigate(current - 1)
      else if (e.key === 'Home') navigate(0)
      else if (e.key === 'End') navigate(end)
      else if (e.key === 'Escape' && expanded) setExpanded(false)
      else if (e.key === 'Escape') jump(index)
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) togglePlay()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })

  function start(mode: 'line' | 'retry') {
    setPlaying(false)
    setStudy({ mode, base: index - 1, moves: makeLine(position(game, index - 1), scores[index - 1].pv), step: 0 })
  }
  function move(m: Move) {
    setPlaying(false)
    showCoach()
    if (study?.mode === 'retry' && !study.step) {
      const correct = m.lan === study.moves[0].lan || m.san.endsWith('#')
      setStudy({ ...study, moves: correct ? [m] : study.moves, step: correct ? 1 : 0, wrong: !correct, hint: false })
      return
    }
    const moves = [...(study?.moves.slice(0, study.step) || []), m]
    setStudy({ mode: 'explore', base: study?.base ?? index, moves, step: moves.length })
  }

  const base = study?.base ?? index
  const last = study?.step ? study.moves[study.step - 1] : game.moves[base - 1]
  const fen = last?.after ?? position(game, 0)
  const matchesGame = !study || study.moves.slice(0, study.step).every((m, i) => m.lan === game.moves[base + i]?.lan)
  const savedScore = matchesGame ? scores[base + (study?.step ?? 0)] : undefined
  const variation = useVariationScore(game, settings.depth, savedScore ? undefined : study)
  const score = savedScore ?? variation.score
  const state = { game, scores, index, grades, jump }
  const arrow = study && (isLine || study.hint) ? study.moves[study.step] : undefined

  function download() {
    const href = URL.createObjectURL(new Blob([game.pgn], { type: 'application/x-chess-pgn' }))
    const a = document.createElement('a')
    a.href = href
    a.download = 'aftermove.pgn'
    a.click()
    setTimeout(() => URL.revokeObjectURL(href), 30000)
  }

  const percent = Math.round(100 * scores.length / (total + 1))
  const progress = !done && <div className="progress" role="status">
    {failed ? <><span>Analysis interrupted.</span><button onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Restart</button></> :
      <><span>Analysing on this device</span><progress max={total + 1} value={scores.length} /><b>{percent}%</b></>}
  </div>

  const feedback = !study ? <Feedback key={index} state={state} line={() => start('line')} retry={() => start('retry')} /> :
    <div className="feedback study">
      <div className="verdict"><h3>{isLine ? 'Best line' : study.mode === 'explore' ? 'Your variation' : study.step ? 'Correct!' : 'Find the best move'}</h3>
        {score ? <ScoreChip score={score} /> : variation.failed ?
          <button className="score-status" onClick={variation.retry}>Retry analysis</button> :
          <span className="score-status" role="status">Analysing…</span>}
        <button className="close-study" aria-label="Close variation" onClick={() => jump(index)}><X size={18} /></button>
      </div>
      {study.mode === 'retry' ? <>
        <p role="status">{study.step ? notation(study.moves[0]) + ' is the best move here.' :
          study.wrong ? 'Stockfish prefers another move. Try again or reveal a hint.' :
          sideName[game.moves[index - 1].color] + ' to move. Tap a piece, then its destination, or drag it.'}</p>
        <div className="actions">{study.step ?
          <button onClick={() => jump(index)}>Back to review</button> :
          <><button onClick={() => setStudy({ ...study, hint: !study.hint })}><Lightbulb />{study.hint ? 'Hide hint' : 'Hint'}</button>
          <button onClick={() => start('line')}>Show line</button></>}</div>
      </> : <>
        <Line moves={study.moves} step={study.step} setStep={step => { setPlaying(false); setStudy({ ...study, step }) }} />
        <div className="actions">
          <button onClick={() => jump(index)}>Back to review</button>
          {isLine ? <button onClick={() => navigate(current === end ? 0 : current + 1)}>{current === end ? 'Restart' : 'Next in line'}<ChevronRight /></button> :
            <button onClick={() => study.step <= 1 ? jump(index) : setStudy({ ...study, step: study.step - 1 })}><Undo2 />Undo</button>}
        </div>
      </>}
    </div>

  const overview = <div className="overview">
    <GameHeading game={game} />
    <Graph {...state} />
  </div>
  const history = <section className="history">
    <div className="history-header"><Tabs summary={summary} setSummary={setSummary} />
      <span className="engine"><i className={failed ? 'off' : ''} />Stockfish 19</span>
    </div>
    {summary ? <Summary {...state} jump={chooseMove} /> : <Moves {...state} jump={chooseMove} />}
  </section>

  return <main className={'workspace' + (phone && expanded ? ' expanded' : '')}>
    <Board game={game} index={base} orientation={orientation} settings={settings} last={last}
      quality={!study ? grades[index - 1]?.quality : undefined} arrow={arrow}
      fen={fen} score={score} unavailable={variation.failed || (!score && !study?.step && failed)} onMove={move} />

    <section className="review" aria-label="Game review">
      {phone ? <>
        {progress}
        <PhoneTabs tab={tab} expanded={expanded} progress={!done && !failed ? percent : undefined}
          index={index} game={game} onExpand={() => setExpanded(!expanded)}
          onSelect={next => next === 'Coach' ? showCoach() : setTab(next)} />
        {tab === 'Coach' && <section className="coach-panel" aria-label="Coach">
          {!study && <Graph {...state} />}
          <div className="coach-content">{feedback}</div>
        </section>}
        {tab === 'Moves' && <Moves {...state} jump={chooseMove} />}
        {tab === 'Summary' && <div className="phone-summary scroll">
          {overview}
          <Summary {...state} jump={chooseMove} />
        </div>}
      </> : <>
        {overview}
        {progress}
        {feedback}
        {history}
      </>}
      <div className="controls">
        <button title="Flip board" aria-label="Flip board" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')}><ArrowDownUp size={19} /></button>
        <button aria-label="First position" disabled={!current} onClick={() => navigate(0)}><ChevronFirst /></button>
        <button aria-label="Previous move" disabled={!current} onClick={() => navigate(current - 1)}><ChevronLeft /></button>
        <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button aria-label="Next move" disabled={current === end} onClick={() => navigate(current + 1)}><ChevronRight /></button>
        <button aria-label="Last position" disabled={current === end} onClick={() => navigate(end)}><ChevronLast /></button>
        <button title="Download PGN" aria-label="Download PGN" onClick={download}><Download size={19} /></button>
      </div>
    </section>
  </main>
}
