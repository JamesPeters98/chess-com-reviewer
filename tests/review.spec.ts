import { test, expect, type Page } from '@playwright/test'

const short = '[White "Test White"]\n[Black "Test Black"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function start(page: Page) {
  await page.goto('/')
  await expect(page.locator('.verdict')).toContainText('Bxf7+')
}
async function selectSquare(page: Page, square: string) {
  const board = page.locator('cg-board')
  const box = (await board.boundingBox())!
  const position = { x: (square.charCodeAt(0) - 96.5) * box.width / 8, y: (8.5 - Number(square[1])) * box.height / 8 }
  if (test.info().project.name === 'iPhone') await board.tap({ position })
  else await board.click({ position })
}
async function paste(page: Page, pgn: string) {
  await button(page, 'Import game').click()
  await button(page, 'PGN').click()
  await page.locator('textarea').fill(pgn)
  await button(page, 'Review game').click()
}

test('navigation, best line, summary and touch retry', async ({ page }) => {
  await start(page)
  await expect(page.locator('.board-area')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await button(page, 'Previous move').click()
  await expect(page.locator('.feedback')).toContainText('Blunder')
  await button(page, 'Best move').click()
  await expect(page.locator('.cg-shapes line')).toHaveCount(1)
  await button(page, 'Next move').click()
  await expect(page.locator('.line [aria-current]')).toHaveCount(1)
  await expect(page.locator('.study .score-chip')).toBeVisible()
  await expect(page.locator('.bar')).toHaveAttribute('aria-label', 'Evaluation ' + await page.locator('.study .score-chip').innerText())
  await page.locator('.close-study').click()
  await button(page, 'Next move').click()
  await button(page, 'Retry').click()
  await selectSquare(page, 'd4')
  await selectSquare(page, 'd5')
  await expect(page.locator('.study')).toContainText('Try again')
  await button(page, 'Hint').click()
  await selectSquare(page, 'c4')
  await selectSquare(page, 'f7')
  await expect(page.locator('.study')).toContainText('Correct!')
  await expect(page.locator('.study .score-chip')).toContainText('+')
  await page.locator('.close-study').click()
  await button(page, 'Flip board').click()
  await expect(page.locator('.ground')).toHaveClass(/orientation-black/)
  await button(page, 'Summary').click()
  await button(page, 'Black Blunder moves').click()
  await expect(page.locator('.feedback')).toContainText('Blunder')
  await button(page, 'First position').click()
  await expect(page.locator('.feedback')).toContainText('Starting')
  await button(page, 'Play').click()
  await expect(page.locator('.feedback')).toContainText('1. e4')
})

test('PGN validation, real engine, persistence, deletion', async ({ page }) => {
  await start(page)
  await paste(page, 'invalid')
  await expect(page.getByRole('alert')).toBeVisible()
  await page.locator('textarea').fill(short)
  await button(page, 'Review game').click()
  await expect(page.locator('.player.white')).toContainText('Test White')
  await button(page, 'Last position').click()
  await expect(page.locator('.feedback')).toContainText('checkmate', { timeout: 20000 })
  await button(page, 'Summary').click()
  await expect(page.locator('.summary')).toContainText('%')
  await page.reload()
  await expect(page.locator('.player.black')).toContainText('Test Black')
  await button(page, 'My games').click()
  await expect(page.locator('.saved-game')).toContainText('Accuracy')
  await button(page, 'Remove game').click()
  await button(page, 'Remove').click()
  await expect(page.locator('.player.white')).toContainText('AmberFox')
})

test('archive selection rotates the board to the player', async ({ page }) => {
  await page.route('**/api/player/testblack/games/*', route => route.fulfill({ json: { archives: ['https://api.chess.com/pub/player/testblack/games/2025/01'] } }))
  await page.route('**/api/player/testblack/games/2025/01', route => route.fulfill({ json: { games: [{
    rules: 'chess', pgn: short.replace('Test Black', 'TestBlack'), end_time: 1737200000, time_control: '600',
    white: { username: 'Other', rating: 1200 }, black: { username: 'TestBlack', rating: 1200, result: 'win' },
  }] } }))
  await start(page)
  await button(page, 'Import game').click()
  await page.getByLabel('Chess.com username').fill('TestBlack')
  await button(page, 'Find').click()
  await page.getByText('vs Other', { exact: false }).click()
  await expect(page.locator('.ground')).toHaveClass(/orientation-black/)
})

test('no horizontal scrolling on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  await button(page, 'Settings').click()
  await button(page, 'blue board').click()
  await button(page, 'Close').click()
  await expect(page.locator('.board-column')).toHaveClass(/blue/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('free play evaluates new positions, undo restores the score and the game stays intact', async ({ page }) => {
  await start(page)
  await paste(page, '[SetUp "1"]\n[FEN "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n\n1. e4 Nc6 *')
  await expect(page.locator('.progress')).toHaveCount(0)
  await button(page, 'First position').click()
  await selectSquare(page, 'd2')
  await selectSquare(page, 'd4')
  const chip = page.locator('.study .score-chip')
  await expect(chip).toHaveText(/^\+[1-9]/)
  const firstScore = await chip.innerText()
  await expect(page.locator('.bar')).toHaveAttribute('aria-label', 'Evaluation ' + firstScore)
  await selectSquare(page, 'e7')
  await selectSquare(page, 'e5')
  await expect(page.locator('.line')).toContainText('e5')
  await expect(chip).toHaveText(/^\+[1-9]/)
  await button(page, 'Undo').click()
  await expect(chip).toHaveText(firstScore)
  await page.locator('.close-study').click()
  await button(page, 'Next move').click()
  await expect(page.locator('.verdict')).toContainText('1. e4')
})

test('unavailable variation scores never draw an equal bar and can be retried', async ({ page }) => {
  await start(page)
  await page.route('**/engine/*.js', route => route.abort(), { times: 1 })
  await button(page, 'Previous move').click()
  await button(page, 'Best move').click()
  await button(page, 'Next move').click()
  await expect(page.locator('.bar')).toHaveAttribute('aria-label', 'Evaluation unavailable')
  await expect(page.locator('.bar span')).toHaveCount(0)
  await button(page, 'Retry analysis').click()
  await expect(page.locator('.study .score-chip')).toBeVisible()
})
