import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseGame, makeLine, numberOf, position, sample, timeControl } from '../src/game.ts'
import { grade, accuracy, explain, chances } from '../src/scoring.ts'
import { readScore, type Score } from '../src/engine.ts'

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
