import {
  applyFinishingStock,
  appendFinishingMovements,
  appendCuttingMovements,
  appendPurificationReceiptMovements,
  applyCuttingStock,
  applyPurificationReceipts,
  collectCardedStockRows,
  isBaleHeldInStock,
} from './fibreFinishing.js'
import { getSilageBagSeriesCode, getSilageRecordSerial } from './silageCodes.js'
import {
  applyStockCreations,
  appendStockCreationMovements,
  classifyStockCreationForm,
} from './stockCreation.js'
import { brushingOutputCodes, buildStockCode, canonicalizeFibreStockCode } from './stockCodes.js'
import { effectiveBaleSerial } from './stockSerials.js'
import { applyStockWriteOffs, appendStockWriteOffMovements } from './stockWriteOffs.js'

function normalizeBatchNumber(batchNumber) {
  const [yearPart, fieldPart] = String(batchNumber ?? '').split('-')
  const year = Number(yearPart)
  const field = Number(fieldPart)
  if (Number.isNaN(year) || Number.isNaN(field)) {
    return String(batchNumber ?? '')
  }
  return `${year}-${String(field).padStart(3, '0')}`
}

export function getBaleSerialFromCode(baleCode) {
  const serial = Number(String(baleCode ?? '').split('-').slice(-1)[0])
  return Number.isNaN(serial) ? 0 : serial
}

export function productRequiresStock(product) {
  return String(product ?? '').trim().toUpperCase() !== 'CUS'
}

export const STOCK_DASHBOARD_CATEGORIES = [
  { key: 'ubrLoose', label: 'Unbrushed loose fibre' },
  { key: 'brsLoose', label: 'Brushed loose fibre' },
  { key: 'towLoose', label: 'TOW fibre' },
  { key: 'ppurLoose', label: 'Pre-purification fibre' },
  { key: 'purLoose', label: 'Purified loose fibre' },
  { key: 'brsBaled', label: 'Brushed baled fibre' },
  { key: 'ubrBaled', label: 'Unbrushed baled fibre' },
  { key: 'towBaled', label: 'TOW baled' },
  { key: 'silage', label: 'Silage' },
]

/** UBR/BRS/TOW with a number after the grade is baled; SLG (including SLG25 and SLG35) is silage. */
export function getStockDashboardCategory(row) {
  const parts = String(row?.stockCode ?? '')
    .split('-')
    .filter(Boolean)
  if (
    row?.stockForm === 'Silage' ||
    parts.some((part) => part === 'SLG' || part.startsWith('SLG'))
  ) {
    return 'silage'
  }
  const last = parts[parts.length - 1] ?? ''
  if (last === 'PPUR') {
    return 'ppurLoose'
  }
  if (last === 'PUR') {
    return 'purLoose'
  }
  if (/^CAR\d+$/.test(last) || /^CUT\d+$/.test(last) || row?.stockForm === 'Carded') {
    return null
  }
  const gradeIndex = parts.findIndex((part) => part === 'UBR' || part === 'BRS' || part === 'TOW')
  if (gradeIndex < 0) {
    return null
  }
  const grade = parts[gradeIndex]
  const baled = /^\d+$/.test(parts[gradeIndex + 1] ?? '')
  if (grade === 'UBR') {
    return baled ? 'ubrBaled' : 'ubrLoose'
  }
  if (grade === 'BRS') {
    return baled ? 'brsBaled' : 'brsLoose'
  }
  return baled ? 'towBaled' : 'towLoose'
}

export function summarizeStockDashboard(rows) {
  const totals = Object.fromEntries(STOCK_DASHBOARD_CATEGORIES.map((item) => [item.key, 0]))
  for (const row of rows ?? []) {
    const key = getStockDashboardCategory(row)
    if (!key) {
      continue
    }
    totals[key] += Number(row.totalKg) || 0
  }
  for (const key of Object.keys(totals)) {
    totals[key] = Number(totals[key].toFixed(1))
  }
  return totals
}

export function getProductSuffixFromStockCode(stockCode, stockForm) {
  const code = String(stockCode ?? '')
  if (stockForm === 'Silage') {
    if (code.includes('SLG25')) {
      return 'SLG25'
    }
    if (code.includes('SLG35') || code.includes('-SLG-')) {
      return 'SLG35'
    }
    return 'SLG35'
  }
  if (stockForm === 'Baled') {
    const gradeMatch = code.match(/-(UBR|BRS|TOW)-\d+$/)
    if (gradeMatch) {
      return gradeMatch[1]
    }
  }
  const looseMatch = code.match(/-(UBR|BRS|TOW|PPUR|PUR|CUT\d+)$/)
  if (looseMatch) {
    return looseMatch[1]
  }
  const cardedMatch = code.match(/-(CAR\d+)$/)
  return cardedMatch ? cardedMatch[1] : ''
}

export function stockOptionMatchesProduct(option, product) {
  const normalizedProduct = String(product ?? '').trim().toUpperCase()
  if (!productRequiresStock(normalizedProduct)) {
    return false
  }
  const suffix = getProductSuffixFromStockCode(option.stockCode, option.stockForm)
  if (normalizedProduct === 'SLG') {
    return suffix === 'SLG35'
  }
  return suffix === normalizedProduct
}

function ensureLooseEntry(stockMap, code, batchNumber) {
  const canonical = canonicalizeFibreStockCode(code)
  if (!canonical) {
    return ''
  }
  if (!stockMap[canonical]) {
    stockMap[canonical] = {
      stockCode: canonical,
      batchNumber: normalizeBatchNumber(batchNumber) || normalizeBatchNumber(canonical.split('-').slice(0, 2).join('-')),
      totalKg: 0,
      movements: 0,
    }
  }
  return canonical
}

/**
 * One loose-fibre ledger for every screen.
 * Drying adds UBR. Brushing issues deduct UBR and daily output adds BRS and TOW.
 * Baling deducts the loose fibre that went into a bale, except stock created as bales.
 * Purification receipts deduct loose UBR or BRS and add PPUR. Reactor runs deduct PPUR
 * and, once the fibre is weighed, add PUR. Cutting swaps PUR for CUT. Carding deducts
 * CUT and adds loose CAR only when the output was not recorded as bales.
 * Invoices deduct loose fibre. Carded bales are tracked separately.
 */
export function computeLooseStockMap({
  dryingRecords = [],
  brushingStockMovements = [],
  brushingDailyRecords = [],
  balingRecords = [],
  invoiceStockIssues = [],
  purificationRuns = [],
  cardingShifts = [],
  purificationReceipts = [],
  cuttingRecords = [],
  stockCreations = [],
  stockWriteOffs = [],
  countMovements = false,
} = {}) {
  const stockMap = {}

  for (const record of dryingRecords ?? []) {
    const code = ensureLooseEntry(stockMap, buildStockCode(record.batchNumber, 'UBR'), record.batchNumber)
    if (!code) {
      continue
    }
    stockMap[code].totalKg += Number(record.totalDriedKg) || 0
    if (countMovements) {
      stockMap[code].movements += 1
    }
  }

  for (const item of brushingStockMovements ?? []) {
    const code = ensureLooseEntry(stockMap, item.sourceStockCode, item.batchNumber)
    if (!code) {
      continue
    }
    const quantityKg = Number(item.quantityKg) || 0
    stockMap[code].totalKg += item.type === 'issue' ? -quantityKg : quantityKg
    if (countMovements) {
      stockMap[code].movements += 1
    }
  }

  for (const item of brushingDailyRecords ?? []) {
    const { brs: brsCode, tow: towCode } = brushingOutputCodes(item.sourceStockCode)
    const brs = ensureLooseEntry(stockMap, brsCode, item.batchNumber)
    const tow = ensureLooseEntry(stockMap, towCode, item.batchNumber)
    if (brs) {
      stockMap[brs].totalKg += Number(item.brsKg) || 0
      if (countMovements) {
        stockMap[brs].movements += 1
      }
    }
    if (tow) {
      stockMap[tow].totalKg += Number(item.towKg) || 0
      if (countMovements) {
        stockMap[tow].movements += 1
      }
    }
  }

  for (const item of balingRecords ?? []) {
    if (item?.stockCreationId) {
      continue
    }
    const code = ensureLooseEntry(stockMap, item.sourceStockCode, item.batchNumber)
    if (!code) {
      continue
    }
    stockMap[code].totalKg -= Number(item.baleWeightKg) || 0
    if (countMovements) {
      stockMap[code].movements += 1
    }
  }

  applyPurificationReceipts(stockMap, purificationReceipts, { countMovements })
  applyCuttingStock(stockMap, cuttingRecords, { countMovements })
  applyFinishingStock(stockMap, purificationRuns, cardingShifts, { countMovements })
  applyStockWriteOffs(stockMap, stockWriteOffs, { countMovements })
  applyStockCreations(stockMap, stockCreations, { countMovements })

  for (const issue of invoiceStockIssues ?? []) {
    if (issue?.stockForm === 'Carded') {
      continue
    }
    const code = ensureLooseEntry(
      stockMap,
      issue.stockCode,
      issue.batchNumber ?? String(issue.stockCode ?? '').split('-').slice(0, 2).join('-'),
    )
    if (!code) {
      continue
    }
    stockMap[code].totalKg -= Number(issue.quantityKg) || 0
    if (countMovements) {
      stockMap[code].movements += 1
    }
  }

  return stockMap
}

export function computeAbsoluteStockCatalog({
  dryingRecords,
  brushingStockMovements,
  brushingDailyRecords,
  balingRecords,
  silageRecords,
  invoiceStockIssues = [],
  purificationRuns = [],
  cardingShifts = [],
  purificationReceipts = [],
  cuttingRecords = [],
  stockCreations = [],
  stockWriteOffs = [],
}) {
  const stockMap = computeLooseStockMap({
    dryingRecords,
    brushingStockMovements,
    brushingDailyRecords,
    balingRecords,
    invoiceStockIssues,
    purificationRuns,
    cardingShifts,
    purificationReceipts,
    cuttingRecords,
    stockCreations,
    stockWriteOffs,
  })

  const looseStockRows = Object.values(stockMap)
    .map((item) => ({
      ...item,
      totalKg: Number(item.totalKg.toFixed(1)),
      stockForm: 'Loose',
      quantityLabel: null,
      productSuffix: getProductSuffixFromStockCode(item.stockCode, 'Loose'),
    }))
    .filter((item) => item.totalKg > 0)

  const heldBales = (balingRecords ?? []).filter(isBaleHeldInStock)
  const baledMap = heldBales.reduce((map, item) => {
    const seriesCode = canonicalizeFibreStockCode(item.baleSeriesCode)
    if (!map[seriesCode]) {
      map[seriesCode] = {
        stockCode: seriesCode,
        batchNumber: normalizeBatchNumber(item.batchNumber),
        totalKg: 0,
        stockForm: 'Baled',
        quantityLabel: 0,
      }
    }
    map[seriesCode].totalKg += item.baleWeightKg
    map[seriesCode].quantityLabel += 1
    return map
  }, {})
  const baledCreationIds = new Set(
    (balingRecords ?? []).map((record) => record.stockCreationId).filter(Boolean),
  )
  for (const creation of stockCreations ?? []) {
    if (classifyStockCreationForm(creation) !== 'Baled' || baledCreationIds.has(creation.id)) {
      continue
    }
    const seriesCode = canonicalizeFibreStockCode(creation.stockCode)
    const kg = Number(creation.quantityKg) || 0
    if (!seriesCode || kg <= 0) {
      continue
    }
    if (!baledMap[seriesCode]) {
      baledMap[seriesCode] = {
        stockCode: seriesCode,
        batchNumber: normalizeBatchNumber(creation.batchNumber),
        totalKg: 0,
        stockForm: 'Baled',
        quantityLabel: 0,
      }
    }
    baledMap[seriesCode].totalKg += kg
    baledMap[seriesCode].quantityLabel += Number(creation.baleCount) || 0
  }
  const baledStockRows = Object.values(baledMap).map((item) => ({
    ...item,
    totalKg: Number(item.totalKg.toFixed(1)),
    productSuffix: getProductSuffixFromStockCode(item.stockCode, 'Baled'),
  }))

  const silageMap = (silageRecords ?? []).reduce((map, item) => {
    const seriesCode = getSilageBagSeriesCode(item)
    if (!map[seriesCode]) {
      map[seriesCode] = {
        stockCode: seriesCode,
        batchNumber: normalizeBatchNumber(item.batchNumber),
        totalKg: 0,
        stockForm: 'Silage',
        quantityLabel: 0,
      }
    }
    map[seriesCode].totalKg += item.massKg
    map[seriesCode].quantityLabel += 1
    return map
  }, {})
  const silageCreationIds = new Set(
    (silageRecords ?? []).map((record) => record.stockCreationId).filter(Boolean),
  )
  for (const creation of stockCreations ?? []) {
    if (classifyStockCreationForm(creation) !== 'Silage' || silageCreationIds.has(creation.id)) {
      continue
    }
    const seriesCode = canonicalizeFibreStockCode(creation.stockCode)
    const kg = Number(creation.quantityKg) || 0
    if (!seriesCode || kg <= 0) {
      continue
    }
    if (!silageMap[seriesCode]) {
      silageMap[seriesCode] = {
        stockCode: seriesCode,
        batchNumber: normalizeBatchNumber(creation.batchNumber),
        totalKg: 0,
        stockForm: 'Silage',
        quantityLabel: 0,
      }
    }
    silageMap[seriesCode].totalKg += kg
    silageMap[seriesCode].quantityLabel += Number(creation.baleCount) || 0
  }
  const silageStockRows = Object.values(silageMap).map((item) => ({
    ...item,
    totalKg: Number(item.totalKg.toFixed(1)),
    productSuffix: getProductSuffixFromStockCode(item.stockCode, 'Silage'),
  }))

  const cardedStockRows = collectCardedStockRows(cardingShifts, invoiceStockIssues, stockCreations).map((item) => ({
    ...item,
    productSuffix: getProductSuffixFromStockCode(item.stockCode, 'Carded'),
  }))

  return [...looseStockRows, ...baledStockRows, ...cardedStockRows, ...silageStockRows].sort((a, b) => {
    const formOrder = { Loose: 0, Baled: 1, Carded: 2, Silage: 3 }
    const formDiff = formOrder[a.stockForm] - formOrder[b.stockForm]
    if (formDiff !== 0) {
      return formDiff
    }
    return a.stockCode.localeCompare(b.stockCode)
  })
}

export function filterStockOptionsForProduct(product, catalog) {
  return catalog.filter((option) => stockOptionMatchesProduct(option, product))
}

export function findStockOption(catalog, stockCode) {
  return catalog.find((option) => option.stockCode === stockCode) ?? null
}

export function createEmptyStockAllocation() {
  return {
    id: `ALLOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    stockCode: '',
    stockForm: '',
    quantityKg: '',
  }
}

export function sumStockAllocationKg(allocations) {
  return Number(
    (allocations ?? []).reduce((sum, allocation) => sum + (Number(allocation.quantityKg) || 0), 0).toFixed(2),
  )
}

export function normalizeItemStockAllocations(item) {
  if (Array.isArray(item.stockAllocations) && item.stockAllocations.length > 0) {
    return item.stockAllocations
      .map((allocation) => ({
        stockCode: String(allocation.stockCode ?? '').trim(),
        stockForm: allocation.stockForm ?? '',
        quantityKg: Number(allocation.quantityKg),
      }))
      .filter((allocation) => allocation.stockCode && allocation.quantityKg > 0)
  }
  const stockCode = String(item.stockCode ?? '').trim()
  if (!stockCode) {
    return []
  }
  return [
    {
      stockCode,
      stockForm: item.stockForm ?? '',
      quantityKg: Number(item.quantityKg),
    },
  ]
}

export function validateInvoiceStockLines(items, catalog) {
  const errors = []
  const usageByStockCode = {}

  for (const item of items) {
    if (!productRequiresStock(item.product)) {
      continue
    }
    const allocations = Array.isArray(item.stockAllocations)
      ? item.stockAllocations
          .map((allocation) => ({
            stockCode: String(allocation.stockCode ?? '').trim(),
            stockForm: allocation.stockForm ?? '',
            quantityKg: Number(allocation.quantityKg),
          }))
          .filter((allocation) => allocation.stockCode || allocation.quantityKg > 0)
      : normalizeItemStockAllocations(item)

    if (allocations.length === 0) {
      errors.push(
        `${item.product}: add one or more stock sources for this line (custom items do not need stock).`,
      )
      continue
    }

    const lineQuantityKg = Number(item.quantityKg)
    const allocatedKg = sumStockAllocationKg(allocations)
    if (!Number.isNaN(lineQuantityKg) && lineQuantityKg > 0 && Math.abs(allocatedKg - lineQuantityKg) > 0.05) {
      errors.push(
        `${item.product}: stock sources total ${allocatedKg} kg but the line quantity is ${lineQuantityKg} kg.`,
      )
    }

    for (const allocation of allocations) {
      const stockCode = String(allocation.stockCode ?? '').trim()
      const quantityKg = Number(allocation.quantityKg)
      if (!stockCode) {
        errors.push(`${item.product}: each stock source needs a stock code selected.`)
        continue
      }
      if (Number.isNaN(quantityKg) || quantityKg <= 0) {
        errors.push(`${item.product} (${stockCode}): enter a quantity greater than zero for each stock source.`)
        continue
      }
      const option = findStockOption(catalog, stockCode)
      if (!option) {
        errors.push(`${item.product}: stock code ${stockCode} is no longer available.`)
        continue
      }
      if (!stockOptionMatchesProduct(option, item.product)) {
        errors.push(`${item.product}: stock code ${stockCode} does not match this product.`)
        continue
      }
      usageByStockCode[stockCode] = Number(((usageByStockCode[stockCode] ?? 0) + quantityKg).toFixed(2))
    }
  }

  for (const [stockCode, usedKg] of Object.entries(usageByStockCode)) {
    const option = findStockOption(catalog, stockCode)
    if (!option) {
      errors.push(`Stock code ${stockCode} is no longer available.`)
      continue
    }
    if (usedKg > option.totalKg + 0.05) {
      errors.push(
        `${stockCode}: total allocated ${usedKg} kg exceeds ${option.totalKg} kg available.`,
      )
    }
  }

  return errors
}

function consumeBaledStock(balingRecords, baleSeriesCode, quantityKg) {
  const matching = balingRecords
    .filter(
      (record) =>
        isBaleHeldInStock(record) &&
        canonicalizeFibreStockCode(record.baleSeriesCode) ===
          canonicalizeFibreStockCode(baleSeriesCode),
    )
    .sort((a, b) => effectiveBaleSerial(a) - effectiveBaleSerial(b))
  let remaining = quantityKg
  const idsToRemove = new Set()
  const removedRecords = []
  for (const record of matching) {
    if (remaining <= 0) {
      break
    }
    idsToRemove.add(record.id)
    removedRecords.push(record)
    remaining = Number((remaining - record.baleWeightKg).toFixed(2))
  }
  if (remaining > 0.05) {
    const available = matching.reduce((sum, record) => sum + record.baleWeightKg, 0)
    return {
      ok: false,
      message: `Not enough baled stock in ${baleSeriesCode}. Need ${quantityKg} kg but only ${Number(available.toFixed(1))} kg is available.`,
      balingRecords,
      removedRecords: [],
    }
  }
  return {
    ok: true,
    balingRecords: balingRecords.filter((record) => !idsToRemove.has(record.id)),
    removedRecords,
  }
}

function consumeSilageStock(silageRecords, seriesCode, quantityKg) {
  const matching = silageRecords
    .filter((record) => getSilageBagSeriesCode(record) === seriesCode)
    .sort((a, b) => getSilageRecordSerial(a) - getSilageRecordSerial(b))
  let remaining = quantityKg
  const idsToRemove = new Set()
  const removedRecords = []
  for (const record of matching) {
    if (remaining <= 0) {
      break
    }
    idsToRemove.add(record.id)
    removedRecords.push(record)
    remaining = Number((remaining - record.massKg).toFixed(2))
  }
  if (remaining > 0.05) {
    const available = matching.reduce((sum, record) => sum + record.massKg, 0)
    return {
      ok: false,
      message: `Not enough silage stock in ${seriesCode}. Need ${quantityKg} kg but only ${Number(available.toFixed(1))} kg is available.`,
      silageRecords,
      removedRecords: [],
    }
  }
  return {
    ok: true,
    silageRecords: silageRecords.filter((record) => !idsToRemove.has(record.id)),
    removedRecords,
  }
}

export function applyInvoiceFinalizeStockReduction({
  document,
  balingRecords,
  silageRecords,
  invoiceStockIssues,
}) {
  let nextBalingRecords = balingRecords
  let nextSilageRecords = silageRecords
  const nextInvoiceStockIssues = [...invoiceStockIssues]
  const stockSnapshot = {
    looseIssues: [],
    balingRecords: [],
    silageRecords: [],
  }

  for (const item of document.items) {
    if (!productRequiresStock(item.product)) {
      continue
    }
    const allocations = normalizeItemStockAllocations(item)
    if (allocations.length === 0) {
      return {
        ok: false,
        message: `Line ${item.product} is missing stock allocation.`,
      }
    }

    for (const allocation of allocations) {
      const stockCode = allocation.stockCode
      const stockForm = allocation.stockForm
      const quantityKg = Number(allocation.quantityKg)
      if (!stockCode || !stockForm || Number.isNaN(quantityKg) || quantityKg <= 0) {
        return {
          ok: false,
          message: `Line ${item.product} has an invalid stock allocation.`,
        }
      }

      if (stockForm === 'Loose' || stockForm === 'Carded') {
        const issue = {
          id: `INV-STK-${document.id}-${Date.now()}-${nextInvoiceStockIssues.length + 1}`,
          invoiceId: document.id,
          invoiceDocumentNumber: document.documentNumber,
          stockCode,
          stockForm: stockForm === 'Carded' ? 'Carded' : 'Loose',
          quantityKg,
          batchNumber: stockCode.split('-').slice(0, 2).join('-'),
          date: document.invoiceDate,
        }
        nextInvoiceStockIssues.push(issue)
        stockSnapshot.looseIssues.push(issue)
        continue
      }

      if (stockForm === 'Baled') {
        const result = consumeBaledStock(nextBalingRecords, stockCode, quantityKg)
        if (!result.ok) {
          return { ok: false, message: result.message }
        }
        nextBalingRecords = result.balingRecords
        stockSnapshot.balingRecords.push(...result.removedRecords)
        continue
      }

      if (stockForm === 'Silage') {
        const result = consumeSilageStock(nextSilageRecords, stockCode, quantityKg)
        if (!result.ok) {
          return { ok: false, message: result.message }
        }
        nextSilageRecords = result.silageRecords
        stockSnapshot.silageRecords.push(...result.removedRecords)
        continue
      }

      return {
        ok: false,
        message: `Unsupported stock form "${stockForm}" on line ${item.product}.`,
      }
    }
  }

  return {
    ok: true,
    balingRecords: nextBalingRecords,
    silageRecords: nextSilageRecords,
    invoiceStockIssues: nextInvoiceStockIssues,
    stockSnapshot,
  }
}

function sortStockMovementsNewestFirst(left, right) {
  const dateCompare = String(right.date ?? '').localeCompare(String(left.date ?? ''))
  if (dateCompare !== 0) {
    return dateCompare
  }
  return String(right.id ?? '').localeCompare(String(left.id ?? ''))
}

function formatInvoiceReference(documentNumber) {
  const value = String(documentNumber ?? '').trim()
  if (!value) {
    return ''
  }
  if (value.startsWith('SMP-')) {
    return `Sample ${value}`
  }
  return /^\d+$/.test(value) ? `Invoice ${value}` : value
}

/**
 * Build a chronological stock movement ledger from production and sales sources.
 * Invoice-driven outs cite the invoice document number.
 */
export function buildStockMovements({
  dryingRecords = [],
  brushingStockMovements = [],
  brushingDailyRecords = [],
  balingRecords = [],
  silageRecords = [],
  invoiceStockIssues = [],
  invoiceDocuments = [],
  purificationRuns = [],
  cardingShifts = [],
  purificationReceipts = [],
  cuttingRecords = [],
  stockCreations = [],
  stockWriteOffs = [],
} = {}) {
  const movements = []
  const groupedMovements = new Map()

  const appendGroupedMovement = ({
    idPrefix,
    date,
    stockCode,
    stockForm,
    direction,
    quantityKg,
    source,
    detail,
    reference = '',
    invoiceId = '',
    invoiceDocumentNumber = '',
  }) => {
    const key = [
      idPrefix,
      String(date ?? ''),
      stockCode,
      stockForm,
      direction,
      source,
      detail,
      reference,
      invoiceId,
      invoiceDocumentNumber,
    ].join('|')
    const existing = groupedMovements.get(key)
    if (existing) {
      existing.quantityKg = Number((existing.quantityKg + Number(quantityKg ?? 0)).toFixed(2))
      return
    }
    groupedMovements.set(key, {
      id: `${idPrefix}-${key}`,
      date,
      stockCode,
      stockForm,
      direction,
      quantityKg: Number(quantityKg ?? 0),
      source,
      detail,
      reference,
      invoiceId,
      invoiceDocumentNumber,
    })
  }

  dryingRecords.forEach((record) => {
    const stockCode = buildStockCode(record.batchNumber, 'UBR')
    movements.push({
      id: `DRY-IN-${record.id}`,
      date: record.weighedDate,
      stockCode,
      stockForm: 'Loose',
      direction: 'in',
      quantityKg: Number(record.totalDriedKg ?? 0),
      source: 'Drying',
      detail: `Dried fibre · ${record.machine ?? '—'} · shift ${record.shiftNumber ?? '—'}`,
      reference: '',
    })
  })

  brushingStockMovements.forEach((item) => {
    const isIssue = item.type === 'issue'
    movements.push({
      id: `BRM-${item.id}`,
      date: item.date,
      stockCode: canonicalizeFibreStockCode(item.sourceStockCode),
      stockForm: 'Loose',
      direction: isIssue ? 'out' : 'in',
      quantityKg: Number(item.quantityKg ?? 0),
      source: 'Brushing',
      detail: isIssue ? 'Issued to brushing' : 'Returned from brushing',
      reference: '',
    })
  })

  brushingDailyRecords.forEach((item) => {
    const { brs: brsStockCode, tow: towStockCode } = brushingOutputCodes(item.sourceStockCode)
    if (Number(item.brsKg) > 0) {
      movements.push({
        id: `BRD-BRS-${item.id}`,
        date: item.date,
        stockCode: brsStockCode,
        stockForm: 'Loose',
        direction: 'in',
        quantityKg: Number(item.brsKg ?? 0),
        source: 'Brushing',
        detail: 'Brushing output (BRS)',
        reference: '',
      })
    }
    if (Number(item.towKg) > 0) {
      movements.push({
        id: `BRD-TOW-${item.id}`,
        date: item.date,
        stockCode: towStockCode,
        stockForm: 'Loose',
        direction: 'in',
        quantityKg: Number(item.towKg ?? 0),
        source: 'Brushing',
        detail: 'Brushing output (TOW)',
        reference: '',
      })
    }
  })

  appendPurificationReceiptMovements(movements, purificationReceipts)
  appendCuttingMovements(movements, cuttingRecords)
  appendFinishingMovements(movements, purificationRuns, cardingShifts)
  appendStockCreationMovements(movements, stockCreations)
  appendStockWriteOffMovements(movements, stockWriteOffs)

  const balingSeriesByGroup = balingRecords.reduce((map, item) => {
    if (item.stockCreationId) {
      return map
    }
    const sourceStockCode = canonicalizeFibreStockCode(item.sourceStockCode)
    const baleSeriesCode = canonicalizeFibreStockCode(item.baleSeriesCode)
    const key = `${item.date}|${sourceStockCode}|${baleSeriesCode}`
    if (!map[key]) {
      map[key] = {
        date: item.date,
        sourceStockCode,
        baleSeriesCode,
        totalKg: 0,
        count: 0,
      }
    }
    map[key].totalKg += Number(item.baleWeightKg ?? 0)
    map[key].count += 1
    return map
  }, {})
  Object.values(balingSeriesByGroup).forEach((group) => {
    appendGroupedMovement({
      idPrefix: 'BAL-OUT',
      date: group.date,
      stockCode: group.sourceStockCode,
      stockForm: 'Loose',
      direction: 'out',
      quantityKg: group.totalKg,
      source: 'Baling',
      detail: `Baled into ${group.baleSeriesCode} (${group.count} bale${group.count === 1 ? '' : 's'})`,
      reference: '',
    })
    appendGroupedMovement({
      idPrefix: 'BAL-IN',
      date: group.date,
      stockCode: group.baleSeriesCode,
      stockForm: 'Baled',
      direction: 'in',
      quantityKg: group.totalKg,
      source: 'Baling',
      detail: `${group.count} bale${group.count === 1 ? '' : 's'} created`,
      reference: '',
    })
  })

  const silageSeriesByGroup = silageRecords.reduce((map, item) => {
    if (item.stockCreationId) {
      return map
    }
    const seriesCode = getSilageBagSeriesCode(item)
    const key = `${item.date}|${seriesCode}`
    if (!map[key]) {
      map[key] = {
        date: item.date,
        seriesCode,
        totalKg: 0,
        count: 0,
      }
    }
    map[key].totalKg += Number(item.massKg ?? 0)
    map[key].count += 1
    return map
  }, {})
  Object.values(silageSeriesByGroup).forEach((group) => {
    appendGroupedMovement({
      idPrefix: 'SLG-IN',
      date: group.date,
      stockCode: group.seriesCode,
      stockForm: 'Silage',
      direction: 'in',
      quantityKg: group.totalKg,
      source: 'Silage',
      detail: `${group.count} bag${group.count === 1 ? '' : 's'} created`,
      reference: '',
    })
  })

  invoiceStockIssues.forEach((issue) => {
    const invoiceRef = formatInvoiceReference(issue.invoiceDocumentNumber)
    const carded = issue.stockForm === 'Carded'
    const issuedDocument = invoiceDocuments.find((document) => document.id === issue.invoiceId)
    const sampleIssue = issuedDocument?.documentType === 'sample'
    movements.push({
      id: `INV-LOOSE-${issue.id}`,
      date: issue.date,
      stockCode: canonicalizeFibreStockCode(issue.stockCode),
      stockForm: carded ? 'Carded' : 'Loose',
      direction: 'out',
      quantityKg: Number(issue.quantityKg ?? 0),
      source: sampleIssue ? 'Sample' : 'Sale',
      detail: sampleIssue
        ? 'Issued as a sample'
        : carded
          ? 'Sold on invoice (carded bales)'
          : 'Sold on invoice (loose fibre)',
      reference: invoiceRef,
      invoiceId: issue.invoiceId ?? '',
      invoiceDocumentNumber: issue.invoiceDocumentNumber ?? '',
    })
  })

  invoiceDocuments.forEach((document) => {
    if (document?.documentType !== 'invoice' && document?.documentType !== 'sample') {
      return
    }
    if (document.status !== 'finalized' && document.status !== 'confirmed') {
      return
    }
    const snapshot = document.finalizedStockSnapshot
    if (!snapshot) {
      return
    }
    const invoiceRef = formatInvoiceReference(document.documentNumber)
    const sampleIssue = document.documentType === 'sample'
    const saleDate = document.finalizedAt
      ? String(document.finalizedAt).slice(0, 10)
      : document.invoiceDate

    const baledSalesBySeries = (snapshot.balingRecords ?? []).reduce((map, record) => {
      const key = canonicalizeFibreStockCode(record.baleSeriesCode)
      if (!map[key]) {
        map[key] = { stockCode: key, totalKg: 0, count: 0 }
      }
      map[key].totalKg += Number(record.baleWeightKg ?? 0)
      map[key].count += 1
      return map
    }, {})
    Object.values(baledSalesBySeries).forEach((group) => {
      appendGroupedMovement({
        idPrefix: 'INV-BAL',
        date: saleDate,
        stockCode: group.stockCode,
        stockForm: 'Baled',
        direction: 'out',
        quantityKg: group.totalKg,
        source: sampleIssue ? 'Sample' : 'Sale',
        detail: sampleIssue
          ? `Issued as a sample (${group.count} bale${group.count === 1 ? '' : 's'})`
          : `Sold on invoice (${group.count} bale${group.count === 1 ? '' : 's'})`,
        reference: invoiceRef,
        invoiceId: document.id,
        invoiceDocumentNumber: document.documentNumber ?? '',
      })
    })

    const silageSalesBySeries = (snapshot.silageRecords ?? []).reduce((map, record) => {
      const key = getSilageBagSeriesCode(record)
      if (!map[key]) {
        map[key] = { stockCode: key, totalKg: 0, count: 0 }
      }
      map[key].totalKg += Number(record.massKg ?? 0)
      map[key].count += 1
      return map
    }, {})
    Object.values(silageSalesBySeries).forEach((group) => {
      appendGroupedMovement({
        idPrefix: 'INV-SLG',
        date: saleDate,
        stockCode: group.stockCode,
        stockForm: 'Silage',
        direction: 'out',
        quantityKg: group.totalKg,
        source: sampleIssue ? 'Sample' : 'Sale',
        detail: sampleIssue
          ? `Issued as a sample (${group.count} bag${group.count === 1 ? '' : 's'})`
          : `Sold on invoice (${group.count} bag${group.count === 1 ? '' : 's'})`,
        reference: invoiceRef,
        invoiceId: document.id,
        invoiceDocumentNumber: document.documentNumber ?? '',
      })
    })
  })

  movements.push(...groupedMovements.values())

  return movements.sort(sortStockMovementsNewestFirst)
}

export function restoreInvoiceFinalizeStock({
  document,
  balingRecords,
  silageRecords,
  invoiceStockIssues,
}) {
  const snapshot = document?.finalizedStockSnapshot
  let nextBalingRecords = [...balingRecords]
  let nextSilageRecords = [...silageRecords]
  let nextInvoiceStockIssues = [...invoiceStockIssues]

  if (snapshot) {
    const removedBaleIds = new Set((snapshot.balingRecords ?? []).map((record) => record.id))
    const removedSilageIds = new Set((snapshot.silageRecords ?? []).map((record) => record.id))
    nextBalingRecords = nextBalingRecords.filter((record) => !removedBaleIds.has(record.id))
    nextSilageRecords = nextSilageRecords.filter((record) => !removedSilageIds.has(record.id))
    nextBalingRecords = [...nextBalingRecords, ...(snapshot.balingRecords ?? [])].sort((a, b) =>
      a.baleCode.localeCompare(b.baleCode),
    )
    nextSilageRecords = [...nextSilageRecords, ...(snapshot.silageRecords ?? [])].sort(
      (a, b) => getSilageRecordSerial(a) - getSilageRecordSerial(b),
    )
    const snapshotIssueIds = new Set((snapshot.looseIssues ?? []).map((issue) => issue.id))
    nextInvoiceStockIssues = nextInvoiceStockIssues.filter((issue) => !snapshotIssueIds.has(issue.id))
  } else {
    nextInvoiceStockIssues = nextInvoiceStockIssues.filter((issue) => issue.invoiceId !== document.id)
  }

  return {
    ok: true,
    balingRecords: nextBalingRecords,
    silageRecords: nextSilageRecords,
    invoiceStockIssues: nextInvoiceStockIssues,
  }
}
