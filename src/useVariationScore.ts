import { useEffect, useMemo, useState } from 'react'
import type { Move } from 'chess.js'
import { analysePosition, variationPosition, type Score } from './engine.ts'
import type { Game } from './game.ts'

type Branch = { base: number; moves: Move[]; step: number }

export function useVariationScore(game: Game, depth: number, branch?: Branch) {
  const position = useMemo(() => {
    if (!branch?.step) return
    const moves = game.moves.slice(0, branch.base).concat(branch.moves.slice(0, branch.step))
    return variationPosition(moves)
  }, [game, branch])
  const key = position && depth + ' ' + position.command
  const [cache, setCache] = useState(() => new Map<string, Score>())
  const [failure, setFailure] = useState<string>()
  const score = position?.terminal ?? (key ? cache.get(key) : undefined)
  const failed = !!key && failure === key

  useEffect(() => {
    if (!position || !key || score || failed) return
    let stop: (() => void) | undefined
    // Avoid starting a worker for every intermediate position while scrubbing.
    const timer = window.setTimeout(() => {
      try {
        stop = analysePosition(position, depth, result => {
          setCache(previous => {
            const next = new Map(previous)
            if (next.size >= 64) next.delete(next.keys().next().value!)
            return next.set(key, result)
          })
        }, () => setFailure(key))
      } catch {
        setFailure(key)
      }
    }, 90)
    return () => {
      window.clearTimeout(timer)
      stop?.()
    }
  }, [depth, position, key, score, failed])

  return { score, failed, retry: () => setFailure(undefined) }
}
