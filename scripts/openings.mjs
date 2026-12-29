// Regenerate the bundled lookup from the CC0 Lichess openings database.
import { Chess } from 'chess.js'
import { writeFile } from 'node:fs/promises'

const openings = {}
for (const volume of 'abcde') {
  const response = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${volume}.tsv`)
  if (!response.ok) throw new Error(response.statusText)
  for (const row of (await response.text()).trim().split('\n').slice(1)) {
    const [code, name, moves] = row.split('\t')
    const chess = new Chess()
    chess.loadPgn(moves)
    openings[chess.hash()] = { code, name }
  }
}
await writeFile('public/openings.json', JSON.stringify(openings))
