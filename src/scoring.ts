import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js'
import { makeLine, type Game } from './game.ts'
import type { Score } from './engine.ts'

export const qualities = ['Brilliant', 'Great', 'Best', 'Excellent', 'Good', 'Book', 'Inaccuracy', 'Mistake', 'Blunder'] as const
export type Quality = typeof qualities[number]
export type Grade = { quality: Quality; accuracy: number; loss: number }
export const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const piece = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const sideName = { w: 'White', b: 'Black' }

export function scoreText(score: Score) {
  if (score.mate === 0) return '#'
  if (score.mate) return (score.mate > 0 ? 'M' : '−M') + Math.abs(score.mate)
  return (score.cp > 0 ? '+' : '') + (score.cp / 100).toFixed(1).replace('-0.0', '0.0')
}

export function chances(cp: number) {
  return 100 / (1 + Math.exp(-0.00368208 * cp))
}

function sacrifice(move: Move, reply?: string) {
  if (value[move.piece] < 3 || move.san.endsWith('#')) return false
  if (value[move.piece] - (move.captured ? value[move.captured] : 0) < 2) return false
  return reply?.slice(2, 4) === move.to && Boolean(new Chess(move.after).get(move.to))
}

export function grade(game: Game, index: number, scores: Score[]): Grade {
  const move = game.moves[index - 1]
  const before = scores[index - 1]
  const after = scores[index]
  const sign = move.color === 'w' ? 1 : -1
  const best = move.lan === before.pv[0] || move.san.endsWith('#')
  const loss = best ? 0 : Math.max(0, sign * (chances(before.cp) - chances(after.cp)))
  const accuracy = Math.max(0, 100 * (Math.exp(-0.044 * loss) - 0.012) / 0.988)
  let quality: Quality
  if (loss >= 20) quality = 'Blunder'
  else if (loss >= 10) quality = 'Mistake'
  else if (loss >= 5) quality = 'Inaccuracy'
  else if (index <= Math.min(game.book, 10)) quality = 'Book'
  else if (best && after.cp * sign >= 0 && sacrifice(move, after.pv[0])) quality = 'Brilliant'
  else if (best && index > 1 && (chances(before.cp) - chances(scores[index - 2].cp)) * sign >= 20) quality = 'Great'
  else if (best) quality = 'Best'
  else if (loss < 1.5) quality = 'Excellent'
  else quality = 'Good'
  return { quality, accuracy, loss }
}

export function accuracy(game: Game, grades: Grade[], color: Color) {
  const own = grades.filter((_, i) => game.moves[i].color === color)
  if (!own.length) return '–'
  return (own.reduce((sum, g) => sum + g.accuracy, 0) / own.length).toFixed(1)
}

function captureName(captured: PieceSymbol) {
  return captured === 'p' ? 'a pawn' : 'the ' + piece[captured]
}

export function explain(game: Game, index: number, grade: Grade, before: Score, after: Score) {
  const move = game.moves[index - 1]
  const best = makeLine(move.before, before.pv.slice(0, 1))[0]
  const reply = after.pv.length ? makeLine(move.after, after.pv.slice(0, 1))[0] : undefined
  const opponent = sideName[move.color === 'w' ? 'b' : 'w']
  if (move.san.endsWith('#')) return `${opponent} has no way out of check. ${sideName[move.color]} wins by checkmate.`
  if (index === game.moves.length && game.drawn) return 'This position ends the game in a draw.'
  if (grade.loss >= 5) {
    const alternative = `${best.san} was stronger.`
    if (after.mate && after.mate * (move.color === 'w' ? 1 : -1) < 0)
      return `${alternative} Now ${opponent} can force mate in ${Math.abs(after.mate)}, starting with ${reply?.san}.`
    if (reply?.captured) {
      const alsoPossible = new Chess(best.after).moves({ square: reply.from, verbose: true })
        .some(m => m.lan === reply.lan && m.captured === reply.captured)
      if (alsoPossible)
        return `${opponent} can take ${captureName(reply.captured)} on ${reply.to} after either move. Stockfish prefers ${best.san} to ${move.san}.`
      return `After ${move.san}, ${opponent} can take ${captureName(reply.captured)} with ${reply.san}. ${alternative}`
    }
    if (best.captured) return `${best.san} would have taken ${captureName(best.captured)} on ${best.to}. Try that line instead.`
    if (reply) return `${alternative} After ${reply.san}, the evaluation shifts from ${scoreText(before)} to ${scoreText(after)}.`
  }
  if (grade.quality === 'Brilliant') return `Offering the ${piece[move.piece]} on ${move.to} is sound. Even after ${reply?.san}, ${sideName[move.color]} has enough compensation.`
  if (after.mate && after.mate * (move.color === 'w' ? 1 : -1) > 0) return `${sideName[move.color]} can now force checkmate in ${Math.abs(after.mate)}. Follow the engine line to see how.`
  if (move.san.includes('O-O')) return 'Castling moves the king away from the centre and brings a rook into play.'
  if (move.san.endsWith('+')) {
    const board = new Chess(move.after)
    const replies = board.moves({ verbose: true })
    if (replies.length === 1) return `This check forces ${opponent} to play ${replies[0].san}, the only legal reply.`
    const rights = board.getCastlingRights(board.turn())
    if (replies.every(m => m.piece === 'k') && (rights.k || rights.q))
      return `The ${piece[move.piece]} gives check on ${move.to}. ${opponent} must move the king and loses the right to castle.`
    return `This puts the king in check. ${opponent} has ${replies.length} legal replies${reply ? ', with ' + reply.san + ' the engine’s choice' : ''}.`
  }
  if (grade.quality === 'Book') return `${move.san} follows the ${game.opening.name.split(':')[0]} opening line.`
  if (move.captured) return `The ${piece[move.piece]} takes ${captureName(move.captured)} on ${move.to}.${reply ? ' Stockfish recommends ' + reply.san + ' in reply.' : ''}`
  if (best.lan !== move.lan) return `${move.san} keeps the evaluation close to the engine’s first choice, ${best.san}.`
  return `Stockfish favours this ${piece[move.piece]} move to ${move.to}.${reply ? ' The strongest reply is ' + reply.san + '.' : ''}`
}
