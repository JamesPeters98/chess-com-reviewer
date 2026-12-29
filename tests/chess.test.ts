import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseGame, makeLine, numberOf, position, sample, timeControl } from '../src/game.ts'
import { grade, accuracy, explain, chances } from '../src/scoring.ts'
import { readScore, variationPosition, type Score } from '../src/engine.ts'

const scores: Score[] = JSON.parse(readFileSync('src/sample.json', 'utf8'))
const game = parseGame(sample, JSON.parse(readFileSync('public/openings.json', 'utf8')))

test('recognise an opening with clocks and final result', () => {
  assert.equal(game.opening.code, 'C54')
  assert.equal(game.result, '1-0')
  assert.equal(game.moves.length + 1, scores.length)
  assert.deepEqual(game.clocks[21], { w: '08:36', b: '08:42' })
  assert.equal(timeControl('180+2'), '3 + 2')
})
test('all precomputed lines are legal and coaching is available for every move', () => {
  const grades = game.moves.map((_, i) => grade(game, i + 1, scores))
  for (const [i, score] of scores.entries()) {
    const pv = makeLine(position(game, i), score.pv)
    assert.equal(pv.length, score.pv.length)
    if (i) assert.ok(explain(game, i, grades[i - 1], scores[i - 1], score))
  }
  assert.equal(grades[19].quality, 'Blunder')
  assert.equal(grades[20].quality, 'Great')
  assert.equal(grades[20].accuracy, 100)
  assert.ok(Number(accuracy(game, grades, 'b')) < 100)
})
test('scores and mates are always shown from White’s perspective', () => {
  assert.deepEqual(readScore('info depth 12 score cp 120 nodes 5 pv e7e5', -1), { cp: -120, pv: ['e7e5'] })
  assert.deepEqual(readScore('info depth 12 score mate -2 nodes 5 pv e7e5', -1), { cp: 10000, mate: 2, pv: ['e7e5'] })
  assert.equal(readScore('info depth 8 score cp 55 lowerbound nodes 1 pv a2a4', 1), undefined)
  assert.equal(chances(0), 50)
})
test('custom start, Black to move and nonstandard move number', () => {
  const game = parseGame('[SetUp "1"]\n[FEN "6k1/8/8/8/8/8/3p4/6K1 b - - 0 42"]\n\n42... d1=Q+ *')
  assert.equal(numberOf(game.moves[0]), 42)
  assert.equal(game.moves[0].color, 'b')
  assert.equal(game.moves[0].lan, 'd2d1q')
})
test('reject missing or corrupt input', () => {
  for (const pgn of ['', '1. a7', 'No game', '*']) assert.throws(() => parseGame(pgn))
})

test('variation searches include only the path to the selected move, with the correct sign', () => {
  const moves = parseGame('1. Nf3 d5 2. e3').moves
  const line = moves.slice(0, 2).concat(makeLine(moves[1].after, ['d2d4']))
  assert.equal(variationPosition(line).command, 'position fen ' + moves[0].before + ' moves g1f3 d7d5 d2d4')
  assert.equal(variationPosition(line).sign, -1)
  assert.equal(variationPosition(line.slice(0, 2)).sign, 1)
  assert.equal(variationPosition(line).terminal, undefined)
})

test('variation draws and checkmates are scored without a search', () => {
  const repetition = parseGame('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8').moves
  assert.equal(variationPosition(repetition.slice(0, 4)).terminal, undefined)
  assert.deepEqual(variationPosition(repetition).terminal, { cp: 0, pv: [] })
  assert.deepEqual(variationPosition(parseGame('1. f3 e5 2. g4 Qh4#').moves).terminal,
    { cp: -10000, mate: 0, pv: [] })
})

test('a capture common to both lines is not described as caused by the original move', () => {
  const example = parseGame('1. e4 d5 2. Nf3')
  const text = explain(example, 3, { quality: 'Mistake', loss: 11, accuracy: 60 },
    { cp: 60, pv: ['b1c3'] }, { cp: -80, pv: ['d5e4'] })
  assert.match(text, /after either move/)
  assert.match(text, /Nc3 to Nf3/)
})
