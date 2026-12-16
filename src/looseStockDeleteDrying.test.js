import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  purificationRunNeedsDriedOutput,
  summarizeFibreSentForDrying,
} from './fibreFinishing.js'
import { computeAbsoluteStockCatalog } from './invoiceStock.js'
import { normalizeLooseStockDeletion } from './stockDeletions.js'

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
    cuttingRecords: [],
    stockCreations: [],
    stockDeletions: [],
    ...extra,
  })
}

test('loose stock delete removes kilograms and can be restored by dropping the deletion', () => {
  const creation = {
    id: 'STK-1',
    date: '2026-12-16',
    batchNumber: '2026-027',
    stockForm: 'Loose',
    grade: 'PUR',
    quantityKg: 100,
    stockCode: '2026-027-PUR',
    bales: [],
    note: '',
  }
  assert.equal(catalog({ stockCreations: [creation] }).find((row) => row.stockCode === '2026-027-PUR')?.totalKg, 100)

  const normalized = normalizeLooseStockDeletion(
    { date: '2026-12-16', stockCode: '2026-027-PUR', quantityKg: 40, note: 'Write-off' },
    { onHandKg: 100 },
  )
  assert.equal(normalized.error, '')
  const deletion = { id: 'STKDEL-1', ...normalized.value }
  const afterDelete = catalog({ stockCreations: [creation], stockDeletions: [deletion] })
  assert.equal(afterDelete.find((row) => row.stockCode === '2026-027-PUR')?.totalKg, 60)

  const restored = catalog({ stockCreations: [creation], stockDeletions: [] })
  assert.equal(restored.find((row) => row.stockCode === '2026-027-PUR')?.totalKg, 100)
})

test('loose stock delete cannot exceed on-hand kilograms', () => {
  const result = normalizeLooseStockDeletion(
    { date: '2026-12-16', stockCode: '2026-027-CUT40', quantityKg: 50 },
    { onHandKg: 12.5 },
  )
  assert.match(result.error, /Only 12\.5 kg/)
})

test('sent for drying sums reactor input until dried output is recorded', () => {
  const runs = [
    { id: 'PRUN-1', inputKg: 80, outputKg: 0 },
    { id: 'PRUN-2', inputKg: 55.5, outputKg: '' },
    { id: 'PRUN-3', inputKg: 90, outputKg: 70 },
  ]
  assert.equal(purificationRunNeedsDriedOutput(runs[0]), true)
  assert.equal(purificationRunNeedsDriedOutput(runs[2]), false)
  assert.equal(summarizeFibreSentForDrying(runs), 135.5)

  const afterWeigh = runs.map((run) =>
    run.id === 'PRUN-1' ? { ...run, outputKg: 61, outputWeighedDate: '2026-12-16' } : run,
  )
  assert.equal(summarizeFibreSentForDrying(afterWeigh), 55.5)
})

test('recording dried output clears the full input from sent-for-drying, not the output kg', () => {
  const waiting = [{ id: 'PRUN-1', inputKg: 120, outputKg: 0 }]
  assert.equal(summarizeFibreSentForDrying(waiting), 120)
  const weighed = [{ id: 'PRUN-1', inputKg: 120, outputKg: 95 }]
  assert.equal(summarizeFibreSentForDrying(weighed), 0)
})
