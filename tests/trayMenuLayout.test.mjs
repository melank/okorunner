import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatFixedMenuLabel,
  formatSuggestionMenuLine,
  measureMenuTextWidth,
  TRAY_SUGGESTION_LABEL_WIDTH,
} from '../src/trayMenuLayout.ts'

test('formatFixedMenuLabel should pad short labels to the fixed width', () => {
  const label = formatFixedMenuLabel('短い')
  assert.equal(measureMenuTextWidth(label), TRAY_SUGGESTION_LABEL_WIDTH)
  assert.match(label, /^短い/)
})

test('formatFixedMenuLabel should truncate long labels with an ellipsis', () => {
  const label = formatFixedMenuLabel('とても長い提案タイトルをメニュー幅に収めるための文章です')
  assert.equal(measureMenuTextWidth(label), TRAY_SUGGESTION_LABEL_WIDTH)
  assert.match(label, /…/)
})

test('formatSuggestionMenuLine should put time band and title on one line', () => {
  const line = formatSuggestionMenuLine('夜', '食器を洗う')
  assert.match(line, /^夜 \| 食器を洗う/)
  assert.equal(measureMenuTextWidth(line), TRAY_SUGGESTION_LABEL_WIDTH)
})
