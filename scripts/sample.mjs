// Run the very same engine used by the browser once for the initial sample.
import initEngine from 'stockfish'
import { writeFileSync } from 'node:fs'
import { review } from '../src/engine.ts'
import { parseGame, sample } from '../src/game.ts'

const game = parseGame(sample)
const fish = initEngine('lite-single', line => setImmediate(() => engine.receive(line)))
const engine = { send: command => fish.processCommand(command) }
review(game, 12, engine, scores => {
  if (scores.length === game.moves.length + 1) {
    writeFileSync('src/sample.json', JSON.stringify(scores))
    fish.terminate()
  }
}, () => { throw new Error('Sample analysis failed') })
