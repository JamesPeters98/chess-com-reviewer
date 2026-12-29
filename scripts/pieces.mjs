// Use the same piece artwork for captures and promotion choices as for the board.
import { readFile, writeFile } from 'node:fs/promises'
const input = await readFile('node_modules/@lichess-org/chessground/assets/chessground.cburnett.css', 'utf8')
await writeFile('src/pieces.css', input.replaceAll('.cg-wrap piece.', ':is(.cg-wrap piece, .mini-piece).'))
