import { Chess, type Color, type Move } from 'chess.js'

export const sample = `[Event "Sample game"]
[White "AmberFox"]
[Black "NightOwl"]
[WhiteElo "1548"]
[BlackElo "1572"]
[TimeControl "600"]
[Result "1-0"]

1. e4 {[%clk 0:09:58]} e5 {[%clk 0:09:57]}
2. Nf3 {[%clk 0:09:56]} Nc6 {[%clk 0:09:54]}
3. Bc4 {[%clk 0:09:53]} Bc5 {[%clk 0:09:51]}
4. c3 {[%clk 0:09:48]} Nf6 {[%clk 0:09:49]}
5. d4 {[%clk 0:09:42]} exd4 {[%clk 0:09:38]}
6. cxd4 {[%clk 0:09:39]} Bb4+ {[%clk 0:09:33]}
7. Nc3 {[%clk 0:09:31]} Nxe4 {[%clk 0:09:26]}
8. O-O {[%clk 0:09:25]} Nxc3 {[%clk 0:09:21]}
9. bxc3 {[%clk 0:09:18]} Bxc3 {[%clk 0:09:07]}
10. Qb3 {[%clk 0:08:54]} Bxa1 {[%clk 0:08:42]}
11. Bxf7+ {[%clk 0:08:36]} Kf8 {[%clk 0:08:28]}
12. Bg5 {[%clk 0:08:29]} Ne7 {[%clk 0:08:17]}
13. Ne5 {[%clk 0:08:18]} Bxd4 {[%clk 0:08:08]}
14. Bg6 {[%clk 0:07:56]} d5 {[%clk 0:07:53]}
15. Qf3+ {[%clk 0:07:49]} Bf5 {[%clk 0:07:41]}
16. Bxf5 {[%clk 0:07:45]} Bxe5 {[%clk 0:07:36]}
17. Be6+ {[%clk 0:07:35]} Bf6 {[%clk 0:07:22]}
18. Bxf6 {[%clk 0:07:27]} gxf6 {[%clk 0:07:19]}
19. Qxf6+ {[%clk 0:07:23]} Ke8 {[%clk 0:07:15]}
20. Qf7# {[%clk 0:07:19]} 1-0`

export type Player = { name: string; rating?: string }
export type Opening = { name: string; code?: string }
export type Openings = Record<string, Opening>
export type Game = {
  pgn: string
  moves: Move[]
  players: Record<Color, Player>
  clocks: Record<Color, string>[]
  result: string
  date: string
  time: string
  opening: Opening
  book: number
  drawn: boolean
  demo: boolean
}

export function timeControl(tc?: string) {
  if (!tc || !/^\d+(\+\d+)?$/.test(tc)) return ''
  const [base, increment] = tc.split('+').map(Number)
  const minutes = Math.round(base / 6) / 10
  return increment ? `${minutes} + ${increment}` : `${minutes} min`
}

function clock(value: string) {
  const [hours, minutes, seconds] = value.split(':')
  return [+hours || '', minutes.padStart(2, '0'), seconds.padStart(2, '0')].filter(Boolean).join(':')
}

export function parseGame(input: string, openings: Openings = {}): Game {
  const pgn = input.trim()
  if (!pgn || pgn.length > 500000) throw new Error('Choose a single PGN game under 500 KB.')
  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch {
    throw new Error('Could not read this game. Paste one complete standard chess PGN, including the moves.')
  }
  const headers = chess.getHeaders()
  const moves = chess.history({ verbose: true })
  if (!moves.length) throw new Error('This PGN has no moves to review.')
  if (moves.some(move => move.san === '--')) throw new Error('Games with skipped turns are not supported.')
  const comments = new Map(chess.getComments().map(c => [c.fen, c.comment]))
  const start = Number(headers.TimeControl?.split('+')[0])
  const initial = start > 0 && start < 86400 ? clock(new Date(start * 1000).toISOString().slice(11, 19)) : ''
  const clocks = [{ w: initial, b: initial }]
  let book = 0
  let opening: Opening = { name: headers.Opening || 'Custom game', code: headers.ECO }
  for (const [i, move] of moves.entries()) {
    const value = comments.get(move.after)?.match(/\[%clk\s+(\d+:\d+:\d+)/)?.[1]
    clocks.push({ ...clocks[i], [move.color]: value ? clock(value) : '' })
    if (i < 50) {
      const found = openings[new Chess(move.after).hash()]
      if (found) {
        opening = found
        book = i + 1
      }
    }
  }
  if (clocks.slice(1).every((c, i) => !c[moves[i].color])) {
    for (const c of clocks) c.w = c.b = ''
  }
  function player(side: string) {
    const name = headers[side]
    const rating = headers[side + 'Elo']
    return { name: name && name !== '?' ? name : side, rating: /^\d+$/.test(rating) ? rating : undefined }
  }
  const result = chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') : headers.Result || '*'
  return {
    pgn, moves, clocks, opening, book, result,
    players: { w: player('White'), b: player('Black') },
    date: /^\d{4}\.\d{2}\.\d{2}$/.test(headers.Date) ? headers.Date.replaceAll('.', '-') : '',
    time: timeControl(headers.TimeControl),
    drawn: chess.isDraw(),
    demo: pgn === sample,
  }
}

export function position(game: Game, index: number) {
  return index === 0 ? game.moves[0].before : game.moves[index - 1].after
}

export function numberOf(move: Move) {
  return Number(move.before.split(' ')[5])
}

export function notation(move: Move) {
  return numberOf(move) + (move.color === 'w' ? '. ' : '... ') + move.san
}

export function makeLine(fen: string, pv: string[]) {
  const chess = new Chess(fen)
  return pv.map(uci => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }))
}
