import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sanitizePersistedAppState } from './appStateSanitize.js'
import {
  computeAbsoluteStockCatalog,
  computeLooseStockMap,
  summarizeStockDashboard,
} from './invoiceStock.js'
import {
  applyStockWriteOffs,
  backfillLegacyBaleWriteOffs,
  writeOffsFromDeletedBales,
} from './stockWriteOffs.js'

function catalogOf(args) {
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
    cuttingRecords: [],
    stockCreations: [],
    stockWriteOffs: [],
    ...args,
  })
}

const productionBale = (serial, extra = {}) => ({
  id: extra.id ?? `BAL-${serial}`,
  date: '2026-07-14',
  batchNumber: '2026-027',
  sourceStockCode: '2026-027-UBR',
  baleSeriesCode: '2026-027-UBR-100',
  baleCode: `2026-027-UBR-100-${String(serial).padStart(2, '0')}`,
  baleWeightKg: 100,
  ...extra,
})

test('deleting production bales writes off source loose fibre, so UBR does not rebound', () => {
  const remaining = [38, 39, 40].map((serial) => productionBale(serial))
  const deleted = [9, 10].map((serial) => productionBale(serial))
  const writeOffs = writeOffsFromDeletedBales(deleted)
  assert.equal(writeOffs.length, 2)
  assert.equal(writeOffs[0].stockCode, '2026-027-UBR')
  assert.equal(writeOffs[0].quantityKg, 100)

  const drying = [{ batchNumber: '2026-027', totalDriedKg: 800 }]
  const withoutWriteOff = catalogOf({
    dryingRecords: drying,
    balingRecords: remaining,
  })
  const rebound = withoutWriteOff.find((row) => row.stockCode === '2026-027-UBR')
  assert.equal(rebound.totalKg, 500)

  const withWriteOff = catalogOf({
    dryingRecords: drying,
    balingRecords: remaining,
    stockWriteOffs: writeOffs,
  })
  const held = withWriteOff.find((row) => row.stockCode === '2026-027-UBR')
  assert.equal(held?.totalKg, 300)
})

test('created bales do not write off loose fibre when deleted', () => {
  const created = productionBale(1, { id: 'STK-1-BAL-1', stockCreationId: 'STK-1' })
  assert.deepEqual(writeOffsFromDeletedBales([created]), [])
})

test('live 2716 kg is leftover 2026-027-UBR after 29 production bales were deleted', () => {
  const drying = [{ batchNumber: '2026-027', totalDriedKg: 7497 }]
  const remaining = Array.from({ length: 49 }, (_, index) =>
    productionBale(index < 8 ? index + 1 : index + 30, {
      purificationReceiptId: index < 8 ? `PREC-${index + 1}` : '',
    }),
  )
  const creation = {
    id: 'STK-UBR',
    stockForm: 'Loose',
    stockCode: '2026-027-UBR',
    batchNumber: '2026-027',
    quantityKg: 35.3,
  }
  const otherUbr = [
    { batchNumber: '2026-000', totalDriedKg: 10.6 },
    { batchNumber: '2026-024', totalDriedKg: 73.1 },
  ]

  const jumped = catalogOf({
    dryingRecords: [...otherUbr, ...drying],
    balingRecords: remaining,
    stockCreations: [creation],
  })
  assert.equal(summarizeStockDashboard(jumped).ubrLoose, 2716)

  const writeOffs = Array.from({ length: 29 }, (_, index) => ({
    id: `WOFF-${index}`,
    stockCode: '2026-027-UBR',
    quantityKg: 100,
    sourceBaleId: `BAL-DEL-${index}`,
  }))
  const repaired = catalogOf({
    dryingRecords: [...otherUbr, ...drying],
    balingRecords: remaining,
    stockCreations: [creation],
    stockWriteOffs: writeOffs,
  })
  assert.equal(summarizeStockDashboard(repaired).ubrLoose, 119)
  assert.equal(repaired.find((row) => row.stockCode === '2026-027-UBR')?.totalKg, 35.3)
})

test('hydrate backfills write-offs for the tombstoned 2026-027-UBR-100 bales', () => {
  const deletedBalingIds = ['BAL-1784187511374-1', 'BAL-1784187511374-2']
  const filled = backfillLegacyBaleWriteOffs([], deletedBalingIds)
  assert.equal(filled.length, 2)
  assert.equal(filled[0].stockCode, '2026-027-UBR')
  assert.equal(filled[0].quantityKg, 100)

  const sanitized = sanitizePersistedAppState({
    deletedEntityIds: { balingRecords: deletedBalingIds },
  })
  assert.equal(sanitized.stockWriteOffs.length, 2)
})

test('applyStockWriteOffs deducts from the loose map', () => {
  const stockMap = {}
  applyStockWriteOffs(stockMap, [{ stockCode: '2026-027-UBR', quantityKg: 100 }])
  assert.equal(stockMap['2026-027-UBR'].totalKg, -100)
  const after = computeLooseStockMap({
    dryingRecords: [{ batchNumber: '2026-027', totalDriedKg: 100 }],
    stockWriteOffs: [{ stockCode: '2026-027-UBR', quantityKg: 100 }],
  })
  assert.equal(after['2026-027-UBR'].totalKg, 0)
})
