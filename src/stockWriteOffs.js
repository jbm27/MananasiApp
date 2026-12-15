/** Write-offs keep production fibre consumed after baled stock is deleted. */

import { canonicalizeFibreStockCode, normalizeBatchNumber } from './stockCodes.js'

/**
 * Production bales 2026-027-UBR-100-09 through -37, tombstoned on 15/12/2026.
 * Deleting them stopped deducting 2900 kg from loose UBR and the dashboard jumped
 * to 2716 kg. These rows restore that consumption on hydrate.
 */
const LEGACY_DELETED_UBR100_BALE_IDS = [
  'BAL-1784187511374-1',
  'BAL-1784187511374-2',
  'BAL-1784187521166-1',
  'BAL-1784187521166-2',
  'BAL-1784275196797-1',
  'BAL-1784275196797-2',
  'BAL-1784275196797-3',
  'BAL-1784275201920-1',
  'BAL-1784628938752-1',
  'BAL-1784628938752-2',
  'BAL-1784628946964-1',
  'BAL-1784628946964-2',
  'BAL-1784901045518-1',
  'BAL-1784901045518-2',
  'BAL-1784901045518-3',
  'BAL-1784901045518-4',
  'BAL-1784901051379-1',
  'BAL-1785332943754-1',
  'BAL-1785332961902-1',
  'BAL-1785332961902-2',
  'BAL-1785332969160-1',
  'BAL-1785930042129-1',
  'BAL-1785930052613-1',
  'BAL-1785930052613-2',
  'BAL-1785930062727-1',
  'BAL-1785930062727-2',
  'BAL-1785930067514-1',
  'BAL-1785930087478-1',
  'BAL-1785930087478-2',
]

export function writeOffFromDeletedBale(record) {
  if (!record?.id || record.stockCreationId) {
    return null
  }
  const stockCode = canonicalizeFibreStockCode(record.sourceStockCode)
  const quantityKg = Number(record.baleWeightKg) || 0
  if (!stockCode || quantityKg <= 0) {
    return null
  }
  return {
    id: `WOFF-${record.id}`,
    date: record.date || '',
    stockCode,
    quantityKg,
    sourceBaleId: String(record.id),
    sourceBaleCode: record.baleCode || '',
    baleSeriesCode: canonicalizeFibreStockCode(record.baleSeriesCode),
    detail: record.baleCode
      ? `Deleted baled stock ${record.baleCode}`
      : 'Deleted baled stock',
  }
}

export function writeOffsFromDeletedBales(records = []) {
  return (records ?? []).map(writeOffFromDeletedBale).filter(Boolean)
}

export function applyStockWriteOffs(stockMap, writeOffs = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  for (const writeOff of writeOffs ?? []) {
    const code = canonicalizeFibreStockCode(writeOff.stockCode)
    const kg = Number(writeOff.quantityKg) || 0
    if (!code || kg <= 0) {
      continue
    }
    if (!stockMap[code]) {
      stockMap[code] = {
        stockCode: code,
        batchNumber: normalizeBatchNumber(code.split('-').slice(0, 2).join('-')),
        totalKg: 0,
        movements: 0,
      }
    }
    stockMap[code].totalKg -= kg
    if (countMovements) {
      stockMap[code].movements = Number(stockMap[code].movements ?? 0) + 1
    }
  }
}

export function appendStockWriteOffMovements(movements, writeOffs = []) {
  for (const writeOff of writeOffs ?? []) {
    const kg = Number(writeOff.quantityKg) || 0
    const stockCode = canonicalizeFibreStockCode(writeOff.stockCode)
    if (!stockCode || kg <= 0) {
      continue
    }
    movements.push({
      id: `WOFF-${writeOff.id}`,
      date: writeOff.date,
      stockCode,
      stockForm: 'Loose',
      direction: 'out',
      quantityKg: kg,
      source: 'Stock',
      detail: writeOff.detail || 'Deleted baled stock',
      reference: writeOff.sourceBaleCode || '',
    })
  }
  return movements
}

export function backfillLegacyBaleWriteOffs(writeOffs = [], deletedBalingIds = []) {
  const deleted = new Set((deletedBalingIds ?? []).map(String))
  const have = new Set((writeOffs ?? []).map((item) => String(item.sourceBaleId ?? '')))
  const extra = []
  for (const id of LEGACY_DELETED_UBR100_BALE_IDS) {
    if (!deleted.has(id) || have.has(id)) {
      continue
    }
    extra.push({
      id: `WOFF-${id}`,
      date: '2026-12-15',
      stockCode: '2026-027-UBR',
      quantityKg: 100,
      sourceBaleId: id,
      sourceBaleCode: '',
      baleSeriesCode: '2026-027-UBR-100',
      detail: 'Deleted baled stock 2026-027-UBR-100',
    })
  }
  return extra.length ? [...(writeOffs ?? []), ...extra] : writeOffs ?? []
}
