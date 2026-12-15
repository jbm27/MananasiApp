import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeIncomingAppState } from './stateMerge.js'
import { migrateSilageRecords } from './silageCodes.js'
import {
  matchBaleLabelRange,
  matchSilageLabelRange,
  planStockLineDelete,
} from './stockLineDelete.js'

const stuckLines = [
  {
    id: 'odd-slg25',
    date: '2026-12-10',
    batchNumber: '2026-024',
    massKg: 85,
    dryMatterPercent: 25,
    bagCode: '2026-024-SLG25-060',
  },
  {
    id: 'odd-slg35',
    date: '2026-12-10',
    batchNumber: '2026-024',
    massKg: 25,
    dryMatterPercent: 35,
    bagCode: '2026-024-SLG35-050',
  },
]

test('James SKUs: an unnumbered bag is bag 1, so labels 1–25 find it', () => {
  const labels = matchSilageLabelRange(stuckLines, '2026-024-SLG35-050', 1, 25)
  assert.equal(labels.ok, true)
  assert.equal(labels.records[0].id, 'odd-slg35')
})

test('Delete stock removes the whole silage line even when bag serial is missing', () => {
  const slg35 = planStockLineDelete({
    stockForm: 'Silage',
    stockCode: '2026-024-SLG35-050',
    silageRecords: stuckLines,
  })
  assert.equal(slg35.ok, true)
  assert.deepEqual(slg35.recordIds, ['odd-slg35'])
  assert.equal(slg35.count, 1)
  assert.equal(slg35.totalKg, 25)

  const slg25 = planStockLineDelete({
    stockForm: 'Silage',
    stockCode: '2026-024-SLG25-060',
    silageRecords: stuckLines,
  })
  assert.equal(slg25.ok, true)
  assert.deepEqual(slg25.recordIds, ['odd-slg25'])
  assert.equal(slg25.totalKg, 85)
})

test('Label range 1–1 still finds an unnumbered bag', () => {
  const labels = matchSilageLabelRange(stuckLines, '2026-024-SLG35-050', 1, 1)
  assert.equal(labels.ok, true)
  assert.equal(labels.records.length, 1)
  assert.equal(labels.records[0].id, 'odd-slg35')
})

test('Unnumbered bags get a unique serial without changing the series mass in the code', () => {
  const migrated = migrateSilageRecords(stuckLines)
  assert.equal(migrated[0].bagCode, '2026-024-SLG25-060-0001')
  assert.equal(migrated[1].bagCode, '2026-024-SLG35-050-0001')
  assert.equal(migrated[0].id, 'odd-slg25')
  assert.equal(migrated[1].id, 'odd-slg35')
})

test('Union merge keeps tombstoned silage bags deleted', () => {
  const current = {
    silageRecords: stuckLines,
    deletedEntityIds: {},
  }
  const incoming = {
    silageRecords: [stuckLines[0]],
    deletedEntityIds: { silageRecords: ['odd-slg35'] },
  }
  const merged = mergeIncomingAppState(current, incoming)
  assert.equal(
    merged.silageRecords.some((record) => record.id === 'odd-slg35'),
    false,
  )
  assert.ok(merged.deletedEntityIds.silageRecords.includes('odd-slg35'))
  assert.ok(merged.silageRecords.some((record) => record.id === 'odd-slg25'))
})

test('Baled line delete uses the whole series, not a kg range', () => {
  const balingRecords = [
    {
      id: 'BAL-1',
      baleSeriesCode: '2026-024-BRS-100',
      baleCode: '2026-024-BRS-100',
      baleWeightKg: 100,
    },
  ]
  const oneToOne = matchBaleLabelRange(balingRecords, '2026-024-BRS-100', 1, 1)
  assert.equal(oneToOne.ok, false)
  assert.match(oneToOne.message, /numbers 100/)
  assert.match(oneToOne.message, /100 kg/)

  const plan = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-024-BRS-100',
    balingRecords,
  })
  assert.equal(plan.ok, true)
  assert.deepEqual(plan.recordIds, ['BAL-1'])
})
