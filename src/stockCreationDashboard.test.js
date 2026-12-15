import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isBaleHeldInStock } from './fibreFinishing.js'
import {
  buildStockMovements,
  computeAbsoluteStockCatalog,
  summarizeStockDashboard,
} from './invoiceStock.js'
import { normalizeStockCreation } from './stockCreation.js'

function created(input, id = 'STK-1') {
  const normalized = normalizeStockCreation(input)
  assert.equal(normalized.error, '', normalized.error)
  return { id, ...normalized.value }
}

function dashboardFrom(args) {
  return summarizeStockDashboard(
    computeAbsoluteStockCatalog({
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
      ...args,
    }),
  )
}

function createdMovements(stockCreations, extra = {}) {
  return buildStockMovements({
    dryingRecords: [],
    brushingStockMovements: [],
    brushingDailyRecords: [],
    balingRecords: [],
    silageRecords: [],
    invoiceStockIssues: [],
    invoiceDocuments: [],
    purificationRuns: [],
    cardingShifts: [],
    purificationReceipts: [],
    cuttingRecords: [],
    stockCreations,
    ...extra,
  }).filter((movement) => movement.source === 'Stock')
}

describe('created stock on the dashboard', () => {
  it('adds loose UBR create-stock to unbrushed loose fibre, matching movements', () => {
    const creation = created({
      date: '2026-12-15',
      batchNumber: '2026-027',
      stockForm: 'Loose',
      grade: 'UBR',
      quantityKg: 35.3,
    })
    assert.equal(creation.stockCode, '2026-027-UBR')
    const summary = dashboardFrom({ stockCreations: [creation] })
    assert.equal(summary.ubrLoose, 35.3)
    const movements = createdMovements([creation])
    assert.equal(movements.length, 1)
    assert.equal(movements[0].stockCode, '2026-027-UBR')
    assert.equal(movements[0].quantityKg, 35.3)
  })

  it('still credits loose UBR when stockForm is missing or differently cased', () => {
    const base = {
      id: 'STK-missing',
      date: '2026-12-15',
      batchNumber: '2026-027',
      stockCode: '2026-027-UBR',
      quantityKg: 35.3,
    }
    assert.equal(dashboardFrom({ stockCreations: [base] }).ubrLoose, 35.3)
    assert.equal(
      dashboardFrom({ stockCreations: [{ ...base, id: 'STK-lower', stockForm: 'loose' }] }).ubrLoose,
      35.3,
    )
    assert.equal(createdMovements([base])[0].stockForm, 'Loose')
  })

  it('still shows created loose UBR when production already overdrew that code', () => {
    const creation = created({
      date: '2026-12-15',
      batchNumber: '2026-027',
      stockForm: 'Loose',
      grade: 'UBR',
      quantityKg: 35.3,
    })
    const overdrawn = {
      dryingRecords: [{ batchNumber: '2026-027', totalDriedKg: 100 }],
      balingRecords: [
        {
          id: 'BAL-1',
          batchNumber: '2026-027',
          sourceStockCode: '2026-027-UBR',
          baleWeightKg: 400,
        },
      ],
      stockCreations: [creation],
    }
    const catalog = computeAbsoluteStockCatalog({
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
      ...overdrawn,
    })
    const row = catalog.find((item) => item.stockCode === '2026-027-UBR')
    assert.equal(row?.totalKg, 35.3)
    assert.equal(dashboardFrom(overdrawn).ubrLoose, 35.3)
    const movements = createdMovements([creation], {
      dryingRecords: overdrawn.dryingRecords,
      balingRecords: overdrawn.balingRecords,
    })
    assert.equal(movements[0].quantityKg, 35.3)
  })

  it('adds other loose grades to the matching dashboard cards', () => {
    const grades = [
      ['BRS', 'brsLoose'],
      ['TOW', 'towLoose'],
      ['PPUR', 'ppurLoose'],
      ['PUR', 'purLoose'],
    ]
    for (const [grade, key] of grades) {
      const creation = created({
        date: '2026-12-15',
        batchNumber: '2026-027',
        stockForm: 'Loose',
        grade,
        quantityKg: 10,
      })
      const summary = dashboardFrom({ stockCreations: [creation] })
      assert.equal(summary[key], 10, grade)
    }
  })

  it('adds created bales and silage even when sidecar records are missing, without double-counting', () => {
    const baled = created(
      {
        date: '2026-12-15',
        batchNumber: '2026-027',
        stockForm: 'Baled',
        grade: 'UBR',
        baleWeightKg: 35.3,
        baleCount: 1,
      },
      'STK-B',
    )
    assert.equal(dashboardFrom({ stockCreations: [baled] }).ubrBaled, 35.3)
    assert.equal(createdMovements([baled])[0].quantityKg, 35.3)

    const withBaleRecord = {
      id: 'STK-B-BAL-1',
      stockCreationId: 'STK-B',
      batchNumber: '2026-027',
      baleWeightKg: 35.3,
      baleSeriesCode: baled.stockCode,
      baleCode: `${baled.stockCode}-01`,
    }
    assert.equal(isBaleHeldInStock(withBaleRecord), true)
    assert.equal(
      dashboardFrom({
        stockCreations: [baled],
        balingRecords: [withBaleRecord],
      }).ubrBaled,
      35.3,
    )

    const silage = created(
      {
        date: '2026-12-15',
        batchNumber: '2026-027',
        stockForm: 'Silage',
        dryMatterPercent: 35,
        massKg: 50,
        baleCount: 2,
      },
      'STK-S',
    )
    assert.equal(dashboardFrom({ stockCreations: [silage] }).silage, 100)
    const withBags = [1, 2].map((serial) => ({
      id: `STK-S-SLG-${serial}`,
      stockCreationId: 'STK-S',
      batchNumber: '2026-027',
      massKg: 50,
      dryMatterPercent: 35,
      bagCode: `${silage.stockCode}-${String(serial).padStart(4, '0')}`,
    }))
    assert.equal(
      dashboardFrom({
        stockCreations: [silage],
        silageRecords: withBags,
      }).silage,
      100,
    )
  })
})
