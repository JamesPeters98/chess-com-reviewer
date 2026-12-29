import { useLayoutEffect, useRef, useState } from 'react'
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { Dests } from '@lichess-org/chessground/types'
import { Clock3, X } from 'lucide-react'
import { Badge } from './Badge.tsx'
import { chances, scoreText, sideName, value, type Quality } from './scoring.ts'
import type { Score } from './engine.ts'
import type { Game } from './game.ts'
import type { Settings } from './library.ts'
import '@lichess-org/chessground/assets/chessground.base.css'
import './pieces.css'

type BoardProps = {
  orientation: Color
  settings: Settings
  game: Game
  fen: string
  index: number
  score?: Score
  unavailable?: boolean
  last?: Move
  quality?: Quality
  arrow?: Move
  onMove: (move: Move) => void
}

const role = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn', k: 'king' }
const colour = { w: 'white', b: 'black' } as const

function PlayerRow({ game, color, index }: { game: Game; color: Color; index: number }) {
  const player = game.players[color]
  const time = game.clocks[index][color]
  const captured = game.moves.slice(0, index).filter(m => m.color === color && m.captured).map(m => m.captured!)
    .sort((a, b) => value[a] - value[b])
  return <div className={'player ' + colour[color]}>
    {game.demo ? <img alt="" src={color === 'w' ? '/fox.svg' : '/owl.svg'} /> :
      <span className="avatar">{player.name.slice(0, 1).toUpperCase()}</span>}
    <div className="player-info">
      <div><strong>{player.name}</strong>{player.rating && <span>({player.rating})</span>}</div>
      {captured.length > 0 && <span className="captures cg-wrap" aria-label={'Captured ' + captured.map(p => role[p]).join(', ')}>
        {captured.map((p, i) => <span key={i} className={'mini-piece ' + role[p] + ' ' + (color === 'w' ? 'black' : 'white')} />)}
      </span>}
    </div>
    {time ? <div className="clock"><Clock3 />{time}</div> : <span className="side-label"><i />{sideName[color]}</span>}
  </div>
}

function Ground({ fen, orientation, last, arrow, onMove, settings, quality }: BoardProps) {
  const el = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const [promotion, setPromotion] = useState<{ from: Square; to: Square }>()
  const [revision, setRevision] = useState(0)
  const latest = useRef(onMove)
  latest.current = onMove
  useLayoutEffect(() => {
    const board = Chessground(el.current!, {
      fen, orientation: colour[orientation], coordinates: settings.coordinates,
      drawable: { enabled: false }, premovable: { enabled: false },
      animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 200 },
      movable: { free: false, rookCastle: false },
    })
    api.current = board
    return () => board.destroy()
  }, [settings.coordinates])

  useLayoutEffect(() => {
    const chess = new Chess(fen)
    const dests: Dests = new Map()
    for (const m of chess.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to])
    const turn = colour[chess.turn()]
    const board = api.current!
    board.cancelMove()
    board.set({
      fen, orientation: colour[orientation], turnColor: turn, check: chess.isCheck(),
      lastMove: last && [last.from, last.to],
      movable: { color: turn, dests, events: { after: (orig, dest) => {
        const from = orig as Square, to = dest as Square
        if (chess.get(from)?.type === 'p' && /[18]$/.test(to)) {
          board.set({ fen, turnColor: turn, movable: { dests } })
          setPromotion({ from, to })
        } else {
          latest.current(chess.move({ from, to }))
          // Reapply the position even if an incorrect practice move left the FEN unchanged.
          setRevision(r => r + 1)
        }
      } } },
      drawable: { autoShapes: arrow ? [{ orig: arrow.from, dest: arrow.to, brush: 'green' }] : [] },
    })
    setPromotion(undefined)
  }, [fen, orientation, last, arrow, settings.coordinates, revision])

  let x = last ? last.to.charCodeAt(0) - 97 : 0
  let y = last ? 8 - Number(last.to[1]) : 0
  if (orientation === 'b') { x = 7 - x; y = 7 - y }
  return <div className="board-area">
    <div ref={el} className="ground" aria-label={'Chessboard, ' + (fen.split(' ')[1] === 'w' ? 'White' : 'Black') + ' to move'} />
    {last && quality && <div className="board-badge" style={{ left: (x + .88) * 12.5 + '%', top: (y + .12) * 12.5 + '%' }}>
      <Badge quality={quality} /></div>}
    {promotion && <div className="promote"><div className="cg-wrap">
      {(['q', 'r', 'b', 'n'] as const).map(p => <button key={p} className={'mini-piece ' + role[p] + ' ' + colour[new Chess(fen).turn()]}
        aria-label={'Promote to ' + role[p]} onClick={() => {
          setPromotion(undefined)
          latest.current(new Chess(fen).move({ ...promotion, promotion: p }))
        }} />)}
      <button aria-label="Cancel promotion" onClick={() => setPromotion(undefined)}><X /></button>
    </div></div>}
  </div>
}

export function Board(props: BoardProps) {
  const { score, orientation, game, index } = props
  const status = score ? scoreText(score) : props.unavailable ? 'unavailable' : 'pending'
  return <section className={'board-column ' + props.settings.theme} aria-label="Board">
    <PlayerRow color={orientation === 'w' ? 'b' : 'w'} game={game} index={index} />
    <div className="board-row">
      <div className={'bar ' + colour[orientation]} role="img" aria-label={'Evaluation ' + status}>
        {score ? <>
          <span style={{ height: chances(score.cp) + '%' }} />
          <b className={score.cp >= 0 ? 'favours-white' : 'favours-black'}>{scoreText(score).replace(/^[−+]/, '')}</b>
        </> : <b className="unknown">{props.unavailable ? '–' : '…'}</b>}
      </div>
      <Ground {...props} />
    </div>
    <PlayerRow color={orientation} game={game} index={index} />
  </section>
}
