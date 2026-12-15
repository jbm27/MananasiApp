import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computeAbsoluteStockCatalog,
  summarizeStockDashboard,
} from './invoiceStock.js'
import {
  buildCreatedBalingRecords,
  buildCreatedSilageRecords,
  normalizeStockCreation,
} from './stockCreation.js'
import { migrateBalingRecords } from './stockCodes.js'
import {
  describeStockDeleteConfirm,
  matchBaleLabelRange,
  planStockLineDelete,
} from './stockLineDelete.js'
import {
  defaultSerialRange,
  heldBaleSerials,
  nextBaleSerial,
  serialInputIsPrefix,
  snapToHeldSerial,
} from './stockSerials.js'

function ubr100Bale(serial, extra = {}) {
  return {
    id: extra.id ?? `BAL-UBR-${String(serial).padStart(3, '0')}`,
    batchNumber: '2026-027',
    sourceStockCode: '2026-027-UBR',
    baleSeriesCode: '2026-027-UBR-100',
    baleCode: `2026-027-UBR-100-${String(serial).padStart(2, '0')}`,
    baleWeightKg: 100,
    purificationReceiptId: extra.purificationReceiptId ?? '',
    stockCreationId: extra.stockCreationId,
  }
}

/** Live 2026-027-UBR-100: serials 1–8 broken, 9–78 still on hand (70 / 7000 kg). */
function jamesUbr100Line() {
  return [
    ...Array.from({ length: 8 }, (_, index) =>
      ubr100Bale(index + 1, { purificationReceiptId: `PREC-${index + 1}` }),
    ),
    ...Array.from({ length: 70 }, (_, index) => ubr100Bale(index + 9)),
  ]
}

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
    ...args,
  })
}

test('create bales on an empty series start at serial 1, not the 100 kg weight', () => {
  const normalized = normalizeStockCreation({
    date: '2026-12-15',
    batchNumber: '2026-027',
    stockForm: 'Baled',
    grade: 'UBR',
    baleWeightKg: 100,
    baleCount: 3,
  })
  assert.equal(normalized.error, '')
  const records = buildCreatedBalingRecords({ id: 'STK-1', ...normalized.value }, [])
  assert.deepEqual(
    records.map((record) => record.baleCode),
    ['2026-027-UBR-100-01', '2026-027-UBR-100-02', '2026-027-UBR-100-03'],
  )
  assert.equal(nextBaleSerial([], '2026-027-UBR-100'), 1)
})

test('create does not treat an unnumbered series code as serial 100', () => {
  const existing = [
    {
      id: 'BAL-loose',
      baleSeriesCode: '2026-027-UBR-100',
      baleCode: '2026-027-UBR-100',
      baleWeightKg: 100,
    },
  ]
  assert.equal(nextBaleSerial(existing, '2026-027-UBR-100'), 2)
  const migrated = migrateBalingRecords(existing)
  assert.equal(migrated[0].baleCode, '2026-027-UBR-100-01')
})

test('create continues after the highest serial, including broken bales', () => {
  const records = buildCreatedBalingRecords(
    {
      id: 'STK-MORE',
      date: '2026-12-15',
      batchNumber: '2026-027',
      sourceStockCode: '2026-027-UBR',
      stockCode: '2026-027-UBR-100',
      baleWeightKg: 100,
      baleCount: 1,
    },
    jamesUbr100Line(),
  )
  assert.equal(records[0].baleCode, '2026-027-UBR-100-79')
})

test('consecutive range 9–29 on the 100 kg line is 21 bales / 2100 kg with no gap note', () => {
  const plan = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-027-UBR-100',
    balingRecords: jamesUbr100Line(),
    start: 9,
    end: 29,
  })
  assert.equal(plan.ok, true)
  assert.equal(plan.count, 21)
  assert.equal(plan.totalKg, 2100)
  assert.equal(plan.missingSerials.length, 0)
  assert.equal(
    describeStockDeleteConfirm(plan),
    'Permanently delete 21 bales (2100 kg) from 2026-027-UBR-100 (numbers 9 to 29)?',
  )
})

test('start/end default to first and last on-hand serials (9 and 78, not 8)', () => {
  const held = heldBaleSerials(jamesUbr100Line(), '2026-027-UBR-100')
  assert.equal(held[0], 9)
  assert.equal(held[held.length - 1], 78)
  assert.deepEqual(defaultSerialRange(held), { start: '9', end: '78' })
  assert.equal(held.includes(8), false)
  assert.equal(serialInputIsPrefix('8', held), false)
  assert.equal(serialInputIsPrefix('1', held), true)
  assert.equal(serialInputIsPrefix('9', held), true)
  assert.equal(snapToHeldSerial(1, held, 'start'), '9')
  assert.equal(snapToHeldSerial(8, held, 'start'), '9')
  assert.equal(snapToHeldSerial(100, held, 'end'), '78')
})

test('start or end not on hand is rejected, including 1–8 on 2026-027-UBR-100', () => {
  const startEight = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-027-UBR-100',
    balingRecords: jamesUbr100Line(),
    start: 8,
    end: 29,
  })
  assert.equal(startEight.ok, false)
  assert.match(startEight.message, /Bale 8 is not on hand/)
  assert.match(startEight.message, /broken for purification/)
  assert.match(startEight.message, /On-hand numbers: 9 to 78/)

  const startOne = matchBaleLabelRange(jamesUbr100Line(), '2026-027-UBR-100', 1, 29)
  assert.equal(startOne.ok, false)
  assert.match(startOne.message, /Bale 1 is not on hand/)

  const gapped = jamesUbr100Line().map((record) =>
    record.baleCode.endsWith('-15')
      ? { ...record, purificationReceiptId: 'PREC-15' }
      : record,
  )
  const mid = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-027-UBR-100',
    balingRecords: gapped,
    start: 15,
    end: 29,
  })
  assert.equal(mid.ok, false)
  assert.match(mid.message, /Bale 15 is not on hand/)

  const spanningGap = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-027-UBR-100',
    balingRecords: gapped,
    start: 9,
    end: 29,
  })
  assert.equal(spanningGap.ok, true)
  assert.equal(spanningGap.count, 20)
  assert.match(describeStockDeleteConfirm(spanningGap), /Number 15 is not on hand/)
})

test('empty range still deletes the whole on-hand line (70 / 7000), not broken serials', () => {
  const plan = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-027-UBR-100',
    balingRecords: jamesUbr100Line(),
  })
  assert.equal(plan.ok, true)
  assert.equal(plan.mode, 'line')
  assert.equal(plan.count, 70)
  assert.equal(plan.totalKg, 7000)
  assert.match(describeStockDeleteConfirm(plan), /70 bales, 7000 kg/)
})

test('dashboard tracks create then partial and whole delete', () => {
  const normalized = normalizeStockCreation({
    date: '2026-12-15',
    batchNumber: '2026-040',
    stockForm: 'Baled',
    grade: 'UBR',
    baleWeightKg: 100,
    baleCount: 5,
  })
  const creation = { id: 'STK-D', ...normalized.value }
  const createdBales = buildCreatedBalingRecords(creation, [])
  const afterCreate = catalogOf({
    stockCreations: [creation],
    balingRecords: createdBales,
  })
  const createdRow = afterCreate.find((row) => row.stockCode === '2026-040-UBR-100')
  assert.equal(createdRow.totalKg, 500)
  assert.equal(createdRow.quantityLabel, 5)
  assert.equal(summarizeStockDashboard(afterCreate).ubrBaled, 500)

  const partial = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-040-UBR-100',
    balingRecords: createdBales,
    start: 1,
    end: 2,
  })
  const remaining = createdBales.filter((record) => !partial.recordIds.includes(record.id))
  const afterPartial = catalogOf({
    stockCreations: [creation],
    balingRecords: remaining,
  })
  const partialRow = afterPartial.find((row) => row.stockCode === '2026-040-UBR-100')
  assert.equal(partialRow.totalKg, 300)
  assert.equal(partialRow.quantityLabel, 3)

  const whole = planStockLineDelete({
    stockForm: 'Baled',
    stockCode: '2026-040-UBR-100',
    balingRecords: remaining,
  })
  const none = remaining.filter((record) => !whole.recordIds.includes(record.id))
  assert.deepEqual(whole.stockCreationIds, ['STK-D'])
  const afterWhole = catalogOf({
    stockCreations: [],
    balingRecords: none,
  })
  assert.equal(
    afterWhole.some((row) => row.stockCode === '2026-040-UBR-100'),
    false,
  )
  assert.equal(summarizeStockDashboard(afterWhole).ubrBaled, 0)
})

test('silage create serials and range delete with a missing bag', () => {
  const normalized = normalizeStockCreation({
    date: '2026-12-15',
    batchNumber: '2026-027',
    stockForm: 'Silage',
    dryMatterPercent: 25,
    massKg: 80,
    baleCount: 5,
  })
  const creation = { id: 'STK-S', ...normalized.value }
  const bags = buildCreatedSilageRecords(creation, [])
  assert.deepEqual(
    bags.map((record) => record.bagCode),
    [
      '2026-027-SLG25-080-0001',
      '2026-027-SLG25-080-0002',
      '2026-027-SLG25-080-0003',
      '2026-027-SLG25-080-0004',
      '2026-027-SLG25-080-0005',
    ],
  )
  const withoutTwo = bags.filter((record) => record.bagCode !== '2026-027-SLG25-080-0002')
  const plan = planStockLineDelete({
    stockForm: 'Silage',
    stockCode: '2026-027-SLG25-080',
    silageRecords: withoutTwo,
    start: 1,
    end: 5,
  })
  assert.equal(plan.count, 4)
  assert.equal(plan.totalKg, 320)
  assert.deepEqual(
    plan.missingSerials.map((item) => item.serial),
    [2],
  )
  assert.match(describeStockDeleteConfirm(plan), /would be 5 bags \(400 kg\)/)
  assert.match(describeStockDeleteConfirm(plan), /Number 2 is not on hand/)

  const afterCreate = catalogOf({ stockCreations: [creation], silageRecords: bags })
  assert.equal(summarizeStockDashboard(afterCreate).silage, 400)
})
