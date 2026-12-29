import { get, set } from 'idb-keyval'
import type { Color } from 'chess.js'
import type { Game, Player } from './game.ts'
import type { Score } from './engine.ts'

export type Settings = { theme: 'green' | 'blue' | 'wood'; coordinates: boolean; depth: number }
export type Saved = {
  pgn: string
  players: Record<Color, Player>
  result: string
  time: string
  date: string
  orientation: Color
  depth: number
  scores?: Score[]
  accuracy?: Record<Color, string>
}

export const defaultSettings: Settings = { theme: 'green', coordinates: true, depth: 12 }
export function readSetting(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function writeSetting(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Private browsing may disable persistence. */ }
}

export async function loadLibrary(): Promise<Saved[]> {
  return (await get<Saved[]>('reviews-v1')) || []
}
export function saveLibrary(items: Saved[]) {
  return set('reviews-v1', items)
}

export function entry(game: Game, orientation: Color, depth: number): Saved {
  const { pgn, players, result, date, time } = game
  return { pgn, players, result, time, date, orientation, depth }
}

export type OnlineGame = {
  white: { username: string; rating: number; result: string }
  black: { username: string; rating: number; result: string }
  end_time: number
  pgn: string
  time_control: string
  rules: string
}

export async function fetchArchive<T>(user: string, path: string, signal: AbortSignal): Promise<T> {
  if (!/^[\w-]{2,32}$/.test(user)) throw new Error('Enter a Chess.com username, for example hikaru.')
  const route = '/player/' + user.toLowerCase() + '/games/' + path
  let response = await fetch('/api' + route, { signal })
  if (!response.headers.get('content-type')?.includes('application/json') || response.status === 403 || response.status >= 500) {
    // The public API also accepts direct browser requests on networks where the server is blocked.
    response = await fetch('https://api.chess.com/pub' + route, { signal })
  }
  if (response.status === 404) throw new Error('No archive found. Check the username and try again.')
  if (response.status === 429) throw new Error('The archive is busy. Give it a moment and try again.')
  if (!response.ok) throw new Error('Chess.com is unavailable. Try again or import a PGN instead.')
  return response.json()
}

export function describeResult(result: string) {
  return ({ '1-0': 'White won', '0-1': 'Black won', '1/2-1/2': 'Draw' } as Record<string, string>)[result] || 'Unfinished'
}
