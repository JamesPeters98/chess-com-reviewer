import { type Game } from './game.ts'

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

export function review(game: Game, depth: number, engine: Search, update: (scores: Score[]) => void, error: () => void) {
  const scores: Score[] = []
  const moves = game.moves
  let last: Score | undefined
  let sign = moves[0].color === 'w' ? 1 : -1
  let history = ''
  function next() {
    const index = scores.length
    if (index === moves.length && (game.drawn || moves[index - 1].san.endsWith('#'))) {
      scores.push(game.drawn ? { cp: 0, pv: [] } : { cp: -sign * 10000, mate: 0, pv: [] })
      update([...scores])
      return
    }
    last = undefined
    // Keep the full move sequence so Stockfish can detect repetitions.
    engine.send('position fen ' + moves[0].before + (history ? ' moves' + history : ''))
    engine.send('go depth ' + depth)
  }
  engine.receive = line => {
    if (line === 'uciok') engine.send('isready')
    if (line === 'readyok') next()
    if (line.startsWith('info depth ')) last = readScore(line, sign) ?? last
    if (line.startsWith('bestmove ')) {
      if (!last || !last.pv[0]) return error()
      scores.push(last)
      update([...scores])
      if (scores.length <= moves.length) {
        history += ' ' + moves[scores.length - 1].lan
        sign *= -1
        next()
      }
    }
  }
  engine.send('uci')
}

export function analyse(game: Game, depth: number, update: (scores: Score[]) => void, error: () => void) {
  const worker = new Worker('/engine/stockfish-19-lite-single.js')
  let timer: number
  function stop() {
    window.clearTimeout(timer)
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
  review(game, depth, search, scores => {
    update(scores)
    if (scores.length > game.moves.length) stop()
  }, fail)
  return stop
}
