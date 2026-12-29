import { Chess, type Move } from 'chess.js'
import type { Game } from './game.ts'

export type Score = { cp: number; mate?: number; pv: string[] }
export type Search = { send: (command: string) => void; receive: (line: string) => void }

// UCI reports scores for the side to move. All saved scores here favour White when positive.
export function readScore(line: string, sign: number): Score | undefined {
  const match = line.match(/ score (cp|mate) (-?\d+) .*?\bpv (.+)/)
  if (!match || line.includes('bound')) return
  const value = Number(match[2]) * sign
  const pv = match[3].trim().split(/\s+/).slice(0, 8)
  return match[1] === 'mate' ? { cp: Math.sign(value) * 10000, mate: value, pv } : { cp: value, pv }
}

// Preserve the path to the position so Stockfish can recognise repetitions.
export function searchPosition(moves: Move[], ply: number) {
  const history = moves.slice(0, ply).map(m => m.lan).join(' ')
  const command = 'position fen ' + moves[0].before + (history ? ' moves ' + history : '')
  const whiteToMove = ply ? moves[ply - 1].color === 'b' : moves[0].color === 'w'
  return { command, sign: whiteToMove ? 1 : -1 }
}

type Position = ReturnType<typeof searchPosition>
type Query = (position: Position, result: (score: Score) => void) => void

// The full review and individual variations use the same UCI handshake and score handling.
function connect(engine: Search, depth: number, ready: (query: Query) => void, error: () => void) {
  let last: Score | undefined
  let sign: number
  let result: (score: Score) => void
  const query: Query = (position, onScore) => {
    last = undefined
    sign = position.sign
    result = onScore
    engine.send(position.command)
    engine.send('go depth ' + depth)
  }
  engine.receive = line => {
    if (line === 'uciok') engine.send('isready')
    if (line === 'readyok') ready(query)
    if (line.startsWith('info depth ')) last = readScore(line, sign) ?? last
    if (line.startsWith('bestmove ')) {
      if (!last?.pv[0]) return error()
      result(last)
    }
  }
  engine.send('uci')
}

function terminalScore(move: Move, drawn: boolean): Score | undefined {
  if (move.san.endsWith('#')) return { cp: move.color === 'w' ? 10000 : -10000, mate: 0, pv: [] }
  if (drawn) return { cp: 0, pv: [] }
}

export function review(game: Game, depth: number, engine: Search, update: (scores: Score[]) => void, error: () => void) {
  const scores: Score[] = []
  const moves = game.moves
  const final = terminalScore(moves[moves.length - 1], game.drawn)
  connect(engine, depth, query => {
    function next() {
      if (scores.length === moves.length && final) {
        update([...scores, final])
        return
      }
      query(searchPosition(moves, scores.length), score => {
        scores.push(score)
        update([...scores])
        if (scores.length <= moves.length) next()
      })
    }
    next()
  }, error)
}

function startWorker(error: () => void, start: (search: Search, stop: () => void, fail: () => void) => void) {
  const worker = new Worker('/engine/stockfish-19-lite-single.js')
  let timer: number
  function stop() {
    window.clearTimeout(timer)
    worker.onmessage = null
    worker.onerror = null
    worker.terminate()
  }
  function fail() {
    stop()
    error()
  }
  const search: Search = {
    send(command) {
      window.clearTimeout(timer)
      timer = window.setTimeout(fail, 60000)
      worker.postMessage(command)
    },
    receive() {},
  }
  worker.onmessage = event => search.receive(event.data)
  worker.onerror = fail
  start(search, stop, fail)
  return stop
}

export function analyse(game: Game, depth: number, update: (scores: Score[]) => void, error: () => void) {
  return startWorker(error, (search, stop, fail) => {
    review(game, depth, search, scores => {
      update(scores)
      if (scores.length > game.moves.length) stop()
    }, fail)
  })
}

export function variationPosition(moves: Move[]) {
  const last = moves[moves.length - 1]
  const board = new Chess(last.after)
  // A FEN has no repetition count. Compare the position fields without the move counters.
  const key = last.after.split(' ').slice(0, 4).join(' ') + ' '
  const repeated = moves.filter(m => m.before.startsWith(key)).length >= 2
  const terminal = terminalScore(last, repeated || board.isDraw())
  return { ...searchPosition(moves, moves.length), terminal }
}

export function analysePosition(position: Position, depth: number, update: (score: Score) => void, error: () => void) {
  return startWorker(error, (search, stop, fail) => {
    connect(search, depth, query => {
      query(position, score => {
        stop()
        update(score)
      })
    }, fail)
  })
}
