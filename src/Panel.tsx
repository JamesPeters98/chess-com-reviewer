import { useLayoutEffect, useRef } from 'react'
import { BarChart3, BookOpen, Clock3, Lightbulb, List, Maximize2, Minimize2, RotateCcw, Route } from 'lucide-react'
import type { Move } from 'chess.js'
import { Badge } from './Badge.tsx'
import type { Score } from './engine.ts'
import { notation, numberOf, type Game } from './game.ts'
import { accuracy, explain, qualities, scoreText, type Grade } from './scoring.ts'
import { describeResult } from './library.ts'

export type Current = {
  game: Game
  index: number
  grades: Grade[]
  scores: Score[]
  jump: (i: number) => void
}

export function Graph({ game, scores, grades, index, jump }: Current) {
  const length = game.moves.length
  const points = scores.map(({ cp }, i) => ({ x: i * 400 / length, y: 45 - 42 * Math.tanh(cp / 410) }))
  const point = points[index]
  const path = points.map(p => p.x + ',' + p.y).join(' ')
  const marker = (index / length * 100) + '%'
  return <div className="graph">
    <svg viewBox="0 0 400 90" preserveAspectRatio="none" aria-hidden="true">
      {points.length > 0 && <>
        <polygon points={'0,90 ' + path + ' ' + points.at(-1)!.x + ',90'} fill="#e5e8e7" />
        <polyline points={path} fill="none" stroke="#fafcfb" strokeWidth={1.3} />
      </>}
      <path d="M0 45H400" stroke="#969e9e" strokeDasharray="4 4" strokeWidth=".8" />
      {[.25, .5, .75].map(k => <path key={k} d={'M' + k * 400 + ' 0v90'} stroke="#848d8e" opacity=".3" strokeDasharray="3 3" />)}
    </svg>
    {grades.map((g, i) => g.loss >= 5 && <span key={i} className={'dot ' + g.quality}
      style={{ left: points[i + 1].x / 4 + '%', top: points[i + 1].y / .9 + '%' }} />)}
    <div className="cursor" style={{ left: marker }}>{point && <span style={{ top: point.y / .9 + '%' }} />}</div>
    <input aria-label="Evaluation graph" type="range" min={0} max={length} value={index}
      aria-valuetext={index ? notation(game.moves[index - 1]) : 'Start'} onChange={e => jump(e.target.valueAsNumber)} />
  </div>
}

export function GameHeading({ game }: { game: Game }) {
  const name = game.opening.name.split(',')[0]
  return <div className="heading">
    <div><h1>Game review</h1>{game.demo ? <span className="sample-label">Sample game</span> : <span className="sample-label">{describeResult(game.result)}</span>}</div>
    <div className="metadata"><BookOpen /><span title={game.opening.name}>{name}</span>
      {game.time && <><i /><Clock3 /><span>{game.time}</span></>}
    </div>
  </div>
}

export function ScoreChip({ score }: { score: Score }) {
  return <span className={'score-chip' + (score.cp < 0 ? ' negative' : '')}>{scoreText(score)}</span>
}

export function Feedback({ state, retry, line }: { state: Current; retry: () => void; line: () => void }) {
  const { index, game, grades, scores } = state
  const grade = grades[index - 1]
  const move = game.moves[index - 1]
  if (!index || !grade) return <div className="feedback waiting">
    <h3>{!index ? 'Starting position' : notation(move)}</h3>
    <p>{!index ? 'Step through the moves or play a move on the board to explore a variation.' : 'Waiting for Stockfish to reach this move.'}</p>
  </div>
  const before = scores[index - 1], after = scores[index]
  const quality = grade.quality
  const best = before.pv[0] === move.lan
  return <div className={'feedback ' + quality}>
    <div className="verdict"><Badge quality={quality} /><h3>{notation(move)}</h3>
      <strong>{quality}{['Great', 'Best', 'Good', 'Book'].includes(quality) && ' move'}</strong>
      <ScoreChip score={after} />
    </div>
    <p>{explain(game, index, grade, before, after)}</p>
    <div className="actions">
      <button onClick={line}><Route />{best ? 'Show line' : 'Best move'}</button>
      <button onClick={retry}><RotateCcw />Retry</button>
    </div>
  </div>
}

function useFollowMove(index: number) {
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = list.current!
    const active = box.querySelector<HTMLElement>('[aria-current="step"]')
    const centre = () => {
      box.scrollTop = active ? active.offsetTop - (box.clientHeight - active.offsetHeight) / 2 : 0
      box.scrollLeft = active ? active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2 : 0
    }
    centre()
    const observer = new ResizeObserver(centre)
    observer.observe(box)
    return () => observer.disconnect()
  }, [index])
  return list
}

export function Moves({ game, grades, index, jump }: Current) {
  const list = useFollowMove(index)
  const rows: { num: number; w?: number; b?: number }[] = []
  for (const [i, move] of game.moves.entries()) {
    if (!i || move.color === 'w') rows.push({ num: numberOf(move) })
    rows[rows.length - 1][move.color] = i + 1
  }
  function cell(i?: number) {
    if (!i) return <span />
    const move = game.moves[i - 1]
    const grade = grades[i - 1]
    return <button aria-current={i === index ? 'step' : undefined} aria-label={notation(move)} onClick={() => jump(i)}>
      {move.san}{grade && <Badge quality={grade.quality} />}</button>
  }
  return <div className="moves scroll" ref={list}>
    {rows.map(({ num, w, b }) => <div className="move" key={num}><span>{num}.</span>{cell(w)}{cell(b)}</div>)}
    <div className="end">{game.result === '*' ? 'End of moves' : game.result + ' · ' + describeResult(game.result)}</div>
  </div>
}

export function Summary({ game, grades, index, jump }: Current) {
  return <div className="summary scroll">
    <div className="summary-row"><span>Accuracy</span>{(['w', 'b'] as const).map(c => <div key={c}>
      <small>{c === 'w' ? 'White' : 'Black'}</small>
      <strong>{grades.length === game.moves.length ? accuracy(game, grades, c) + '%' : '…'}</strong></div>)}</div>
    {qualities.map(quality => <div className="summary-row" key={quality}>
      <span><Badge quality={quality} />{quality}</span>
      {(['w', 'b'] as const).map(color => {
        const matches = grades.flatMap((g, i) => g.quality === quality && game.moves[i].color === color ? [i + 1] : [])
        return <button key={color} disabled={!matches.length} aria-label={`${color === 'w' ? 'White' : 'Black'} ${quality} moves`}
          onClick={() => jump(matches.find(i => i > index) ?? matches[0])}>{matches.length}</button>
      })}
    </div>)}
    <p>{game.opening.code} {game.opening.name}</p>
    <p>Tap a count to visit those moves. Accuracy estimates how well each move preserved winning chances.</p>
  </div>
}

export function Tabs({ summary, setSummary }: { summary: boolean; setSummary: (value: boolean) => void }) {
  return <div className="tabs">
    <button aria-pressed={!summary} onClick={() => setSummary(false)}><List />Moves</button>
    <button aria-pressed={summary} onClick={() => setSummary(true)}><BarChart3 />Summary</button>
  </div>
}

const phoneTabs = { Coach: Lightbulb, Moves: List, Summary: BarChart3 }
export type PhoneTab = keyof typeof phoneTabs

export function PhoneTabs({ tab, expanded, index, game, progress, onExpand, onSelect }: {
  index: number
  game: Game
  progress?: number
  tab: PhoneTab
  expanded: boolean
  onExpand: () => void
  onSelect: (tab: PhoneTab) => void
}) {
  return <div className="tabs phone-tabs" role="group" aria-label="Review panels">
    {(Object.keys(phoneTabs) as PhoneTab[]).map(name => {
      const Icon = phoneTabs[name]
      return <button key={name} aria-pressed={tab === name} onClick={() => onSelect(name)}><Icon />{name}</button>
    })}
    {tab === 'Coach' ? <span className="move-count">
      {progress !== undefined ? progress + '%' : (index ? numberOf(game.moves[index - 1]) : 0) + ' / ' + numberOf(game.moves[game.moves.length - 1])}
    </span> : <button aria-label={expanded ? 'Show board' : 'Expand panel'} aria-expanded={expanded} onClick={onExpand}>
      {expanded ? <Minimize2 /> : <Maximize2 />}
    </button>}
  </div>
}

export function Line({ moves, step, setStep }: { moves: Move[]; step: number; setStep: (step: number) => void }) {
  const line = useFollowMove(step)
  return <div className="line" ref={line}>{moves.map((m, i) => <button key={i} onClick={() => setStep(i + 1)} aria-current={step === i + 1 ? 'step' : undefined}>
    {m.color === 'w' || i === 0 ? notation(m) : m.san}
  </button>)}</div>
}
