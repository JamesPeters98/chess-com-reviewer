import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

mkdirSync('public/source', { recursive: true })
const dependencies = ['react', 'react-dom', 'scheduler', 'lucide-react', 'chess.js', 'idb-keyval', '@fontsource-variable/inter', '@lichess-org/chessground']
const notices = dependencies.map(name => {
  const file = name === 'idb-keyval' ? 'LICENCE' : 'LICENSE'
  return name + '\n' + readFileSync('node_modules/' + name + '/' + file, 'utf8')
})
writeFileSync('public/source/NOTICE.txt', `Aftermove web client, Copyright 2026 Aftermove contributors.
Released under the GNU GPL v3 or later, without warranty.
Aftermove source and build instructions
https://github.com/JamesPeters98/chess-com-reviewer
Build with Node.js 24+, npm ci, then npm run build.

Stockfish.js 19 Lite single-threaded, GPL v3.
Copyright 2026 Chess.com LLC, Stockfish contributors and Nathan Rugg.
Complete engine source and build instructions
https://github.com/nmrugg/stockfish.js/tree/v19.0.2
https://github.com/nmrugg/stockfish.js/archive/refs/tags/v19.0.2.tar.gz
Licence at /engine/LICENSE.txt

Chessground by the Lichess team, GPL v3 or later.
Cburnett pieces by Colin M.L. Burnett, GPL.
The piece stylesheet is adapted to display captured pieces.
Opening names by Lichess, CC0, https://github.com/lichess-org/chess-openings

` + notices.join('\n\n'))
