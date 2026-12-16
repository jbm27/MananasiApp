import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addCalendarDays, defaultDateFilterRange } from './kenyaTime.js'

test('addCalendarDays shifts YYYY-MM-DD across month boundaries', () => {
  assert.equal(addCalendarDays('2026-03-01', -1), '2026-02-28')
  assert.equal(addCalendarDays('2026-03-10', 5), '2026-03-15')
})

test('defaultDateFilterRange covers an inclusive last 7 days ending today in Kenya', () => {
  const now = new Date('2026-12-16T12:00:00+03:00')
  const range = defaultDateFilterRange(7, now)
  assert.equal(range.to, '2026-12-16')
  assert.equal(range.from, '2026-12-10')
})
