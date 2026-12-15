import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeIncomingAppState } from './stateMerge.js'
import { migrateSilageRecords } from './silageCodes.js'
import { buildBaleCode, buildBaleSeriesCode, buildStockCode } from './stockCodes.js'
import {
  describeStockDeleteConfirm,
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

function numberedBrsBales(count = 119) {
  const sourceStockCode = buildStockCode('2026-000', 'BRS')
  const seriesCode = buildBaleSeriesCode(sourceStockCode, 100)
  return Array.from({ length: count }, (_, index) => ({
    id: `OPENING-STOCK-BAL-BRS-${String(index + 1).padStart(3, '0')}`,
    baleSeriesCode: seriesCode,
    baleCode: buildBaleCode(sourceStockCode, 100, index + 1),
    baleWeightKg: 100,
  }))
}

test('James SKUs: an unnumbered bag is bag 1, so labels 1–1 find it', () => {
  const labels = matchSilageLabelRange(stuckLines, '2026-024-SLG35-050', 1, 1)
  assert.equal(labels.ok, true)
  assert.equal(labels.records[0].id, 'odd-slg35')
  const tooFar = matchSilageLabelRange(stuckLines, '2026-024-SLG35-050', 1, 25)
  assert.equal(tooFar.ok, false)
  assert.match(tooFar.message, /Bag 25 is not on hand/)
})

test('Empty range deletes the whole silage line even when bag serial is missing', () => {
  const slg35 = planStockLineDelete({
    stockForm: 'Silage',
    stockCode: '2026-024-SLG35-050',
    silageRecords: stuckLines,
  })
  assert.equal(slg35.ok, true)
  assert.equal(slg35.mode, 'line')
  assert.deepEqual(slg35.recordIds, ['odd-slg35'])
  assert.equal(slg35.count, 1)
  assert.equal(slg35.totalKg, 25)
  assert.match(describeStockDeleteConfirm(slg35), /this stock line/)
  assert.match(describeStockDeleteConfirm(slg35), /1 bag, 25 kg/)

  const slg25 = planStockLineDelete({
    stockForm: 'Silage',
    stockCode: '2026-024-SLG25-060',
    silageRecords: stuckLines,
  })
  assert.equal(slg25.ok, true)
  assert.deepEqual(slg25.recordIds, ['odd-slg25'])
  assert.equal(slg25.totalKg, 85)
})

test('Silage 1–1 deletes only that serial, not kilograms', () => {
  const plan = planStockLineDelete({
    stockForm: 'Silage',
    stockCode: '2026-024-SLG35-050',
    silageRecords: stuckLines,
    start: 1,
    end: 1,
  })
  assert.equal(plan.ok, true)
  assert.equal(plan.mode, 'range')
  assert.equal(plan.count, 1)
  assert.equal(plan.totalKg, 25)
  assert.equal(
    describeStockDeleteConfirm(plan),
    'Permanently delete 1 bag (25 kg) from 2026-024-SLG35-050 (numbers 1 to 1)?',
  )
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

test('Bale 1–1 on numbered series 2026-000-BRS-100 deletes one bale, not 119', () => {
  const balingRecords = numberedBrsBales(119)
  const labels = matchBaleLabelRange(balingRecords, '2026-000-BRS-100', 1, 1)
  assert.equal(labels.ok, true)
  assert.equal(labels.records.length, 1)
  assert.equal(labels.records[0].baleCode, '2026-000-BRS-100-01')

  const plan = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-000-BRS-100',
    balingRecords,
    start: 1,
    end: 1,
  })
  assert.equal(plan.ok, true)
  assert.equal(plan.mode, 'range')
  assert.equal(plan.count, 1)
  assert.equal(plan.totalKg, 100)
  assert.deepEqual(plan.recordIds, ['OPENING-STOCK-BAL-BRS-001'])
  assert.equal(
    describeStockDeleteConfirm(plan),
    'Permanently delete 1 bale (100 kg) from 2026-000-BRS-100 (numbers 1 to 1)?',
  )
})

test('Empty range still deletes the whole numbered bale line', () => {
  const balingRecords = numberedBrsBales(119)
  const plan = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-000-BRS-100',
    balingRecords,
  })
  assert.equal(plan.ok, true)
  assert.equal(plan.mode, 'line')
  assert.equal(plan.count, 119)
  assert.equal(plan.totalKg, 11900)
  assert.equal(
    describeStockDeleteConfirm(plan),
    'Permanently delete this stock line? 119 bales, 11900 kg of 2026-000-BRS-100 still on hand will be removed.',
  )
})

test('Unnumbered bale is serial 1, so labels and delete 1–1 find it', () => {
  const balingRecords = [
    {
      id: 'BAL-1',
      baleSeriesCode: '2026-024-BRS-100',
      baleCode: '2026-024-BRS-100',
      baleWeightKg: 100,
    },
  ]
  const oneToOne = matchBaleLabelRange(balingRecords, '2026-024-BRS-100', 1, 1)
  assert.equal(oneToOne.ok, true)
  assert.equal(oneToOne.records[0].id, 'BAL-1')

  const missing = matchBaleLabelRange(balingRecords, '2026-024-BRS-100', 2, 2)
  assert.equal(missing.ok, false)
  assert.match(missing.message, /Bale 2 is not on hand/)
  assert.match(missing.message, /On-hand numbers: 1/)

  const plan = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-024-BRS-100',
    balingRecords,
  })
  assert.equal(plan.ok, true)
  assert.deepEqual(plan.recordIds, ['BAL-1'])
})
