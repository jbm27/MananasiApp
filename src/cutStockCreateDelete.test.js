import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardingCutIssuedKg, summarizeCutDashboard } from './fibreFinishing.js'
import { computeAbsoluteStockCatalog, computeLooseStockMap } from './invoiceStock.js'
import {
  describeLooseStockCreateEffect,
  looseOnHandKg,
  normalizeStockCreation,
  projectLooseOnHandAfterCreate,
} from './stockCreation.js'

/** James CUT40 case: system 245.2, physical 374.5, create 129.3 → expect 374.5 alone. */
const CUTTING_245 = [
  {
    id: 'CUT-1',
    date: '2026-01-01',
    sourceStockCode: '2026-027-PUR',
    batchNumber: '2026-027',
    fibreLength: 40,
    quantityKg: 245.2,
    outputStockCode: '2026-027-CUT40',
  },
]

function catalog(extra = {}) {
  return computeAbsoluteStockCatalog({
    dryingRecords: [],
    brushingStockMovements: [],
    brushingDailyRecords: [],
    balingRecords: [],
    silageRecords: [],
    invoiceStockIssues: [],
    purificationRuns: [],
    cardingShifts: [],
    purificationReceipts: [],
    cuttingRecords: CUTTING_245,
    stockCreations: [],
    ...extra,
  })
}

function cutRow(rows) {
  return rows.find((row) => row.stockCode === '2026-027-CUT40')
}

test('Loose CUT create of 129.3 on 245.2 reaches physical 374.5', () => {
  assert.equal(cutRow(catalog())?.totalKg, 245.2)

  const normalized = normalizeStockCreation({
    date: '2026-12-16',
    batchNumber: '2026-027',
    stockForm: 'Loose',
    grade: 'CUT',
    fibreLength: 40,
    quantityKg: 129.3,
  })
  assert.equal(normalized.error, '')
  assert.equal(normalized.value.stockCode, '2026-027-CUT40')
  assert.equal(normalized.value.quantityKg, 129.3)

  const creation = { id: 'STK-CUT', ...normalized.value }
  const after = catalog({ stockCreations: [creation] })
  assert.equal(cutRow(after)?.totalKg, 374.5)
  assert.equal(summarizeCutDashboard(after).find((item) => item.label === 'CUT40')?.totalKg, 374.5)

  const beforeKg = looseOnHandKg(catalog(), '2026-027-CUT40')
  assert.equal(projectLooseOnHandAfterCreate(beforeKg, 129.3), 374.5)
  assert.match(describeLooseStockCreateEffect('2026-027-CUT40', beforeKg, 129.3), /245\.2 → 374\.5/)
})

test('same create with a 49.4 kg carding issue explains the 325.1 balance', () => {
  const normalized = normalizeStockCreation({
    date: '2026-12-16',
    batchNumber: '2026-027',
    stockForm: 'Loose',
    grade: 'CUT',
    fibreLength: 40,
    quantityKg: 129.3,
  })
  const creation = { id: 'STK-CUT', ...normalized.value }
  const line = {
    id: 'CLN-1',
    sourceStockCode: '2026-027-CUT40',
    batchNumber: '2026-027',
    towKg: 9.4,
    inputKg: 0,
    outputKg: 40,
    outputStockCode: '2026-027-CAR40',
    bales: [{ id: 'B1', weightKg: 40, baleCode: '2026-027-CAR40-40' }],
  }
  assert.equal(cardingCutIssuedKg(line), 49.4)

  const after = catalog({
    stockCreations: [creation],
    cardingShifts: [
      {
        id: 'CSH-1',
        date: '2026-12-16',
        shiftNumber: 1,
        fibreLength: 40,
        sourceStockCode: '2026-027-CUT40',
        runtimeHours: 4,
        lines: [line],
      },
    ],
  })
  assert.equal(cutRow(after)?.totalKg, 325.1)
  assert.equal(245.2 + 129.3 - 49.4, 325.1)
})

test('removing the Loose CUT creation reverses exactly the created kilograms', () => {
  const normalized = normalizeStockCreation({
    date: '2026-12-16',
    batchNumber: '2026-027',
    stockForm: 'Loose',
    grade: 'CUT',
    fibreLength: 40,
    quantityKg: 129.3,
  })
  const creation = { id: 'STK-CUT', ...normalized.value }
  const withCreate = catalog({ stockCreations: [creation] })
  assert.equal(cutRow(withCreate)?.totalKg, 374.5)

  const afterDelete = catalog({ stockCreations: [] })
  assert.equal(cutRow(afterDelete)?.totalKg, 245.2)

  const mapWith = computeLooseStockMap({
    cuttingRecords: CUTTING_245,
    stockCreations: [creation],
  })
  const mapWithout = computeLooseStockMap({
    cuttingRecords: CUTTING_245,
    stockCreations: [],
  })
  assert.equal(Number(mapWith['2026-027-CUT40'].totalKg.toFixed(1)), 374.5)
  assert.equal(Number(mapWithout['2026-027-CUT40'].totalKg.toFixed(1)), 245.2)
})

test('Carded create does not change CUT40 on hand', () => {
  const normalized = normalizeStockCreation({
    date: '2026-12-16',
    batchNumber: '2026-027',
    stockForm: 'Carded',
    fibreLength: 40,
    baleWeights: [129.3],
  })
  assert.equal(normalized.error, '')
  assert.equal(normalized.value.stockCode, '2026-027-CAR40')
  assert.equal(normalized.value.quantityKg, 129.3)

  const creation = {
    id: 'STK-CAR',
    ...normalized.value,
    bales: normalized.value.bales.map((bale, index) => ({
      id: `CBL-${index}`,
      weightKg: bale.weightKg,
      baleCode: bale.baleCode,
    })),
  }
  const after = catalog({ stockCreations: [creation] })
  assert.equal(cutRow(after)?.totalKg, 245.2)
  const car = after.find((row) => row.stockCode === '2026-027-CAR40')
  assert.equal(car?.totalKg, 129.3)
  assert.equal(car?.stockForm, 'Carded')
})
