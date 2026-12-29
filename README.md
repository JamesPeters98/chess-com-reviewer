# Aftermove

A mobile-first chess reviewer that analyses games on your device. Import a completed standard game by Chess.com username, paste its PGN, or choose a PGN from Files. The built-in example uses illustrative usernames, ratings and clocks.

## Review a game

- Use the playback controls, tap a move, or scrub the evaluation graph. Arrow keys and the space bar work with a keyboard.
- On a phone, switch between **Coach**, **Moves** and **Summary** below the board. Expand **Moves** or **Summary** to use the full screen. Selecting a move brings the board and coaching back.
- **Best move** or **Show line** displays Stockfish’s continuation. **Retry** returns to the preceding position so you can play the move yourself. Tap the starting square and destination or drag the piece.
- Choose **Summary** to see accuracy for each side. Tap a count to cycle through moves in that category.
- Play moves directly on the board to explore a variation. The original PGN stays unchanged.
- On iOS 16 or later, open in Safari and choose **Share → Add to Home Screen**. Keep the app in the foreground during analysis. Use Quick depth to reduce battery use.

## Privacy and analysis

Stockfish 19 Lite runs in a single Web Worker on your device. Reviews and preferences live in IndexedDB and local storage in that browser. They do not sync across devices. Download the PGN to keep a separate copy. Importing a PGN does not upload it. A username search sends the username and requested archive month to the server and Chess.com’s public API. The server caches a small number of public responses in memory for two minutes. The browser can also request public archives directly if the server cannot reach Chess.com.

Scores and the graph are from White’s perspective. For a centipawn score c, the reviewer estimates White's chances as 100 / (1 + exp(-0.00368208 × c)). It measures the mover’s loss in percentage points before and after each move. Engine first choices and moves delivering checkmate receive zero loss. The thresholds for inaccuracy, mistake and blunder are 5, 10 and 20 points. Accuracy is the mean of 100 × max(0, (exp(-0.044 × loss) − 0.012) / 0.988) for each side.

Recognised opening lines may receive Book labels in the first ten half-moves. Great and Brilliant use heuristics for exploiting a large swing and offering material with compensation. Classifications, analysis and rule-based explanations are estimates and can change with engine depth. This is an independent project with no affiliation to Chess.com.

## Development

Use Node.js 24 or later and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
npm start
```

The browser tests start a local test server and use a simulated archive plus the real WebAssembly engine.

The repository includes the opening lookup, engine output for the sample, and app icons. Regenerate them with the scripts in the scripts directory. The npm prepare step copies only the lite single-threaded engine into the public directory. The build collects the third-party licence notices. Settings links to the notices and this public repository.

## Licensing

Aftermove is licensed under GPL-3.0-or-later. See LICENSE. The distributed web client includes [Chessground](https://github.com/lichess-org/chessground), Cburnett chess pieces, [chess.js](https://github.com/jhlywa/chess.js), [Stockfish.js 19 Lite](https://github.com/nmrugg/stockfish.js/tree/v19.0.2), and [CC0 opening names](https://github.com/lichess-org/chess-openings). Client source and third-party notices are available under Settings.
