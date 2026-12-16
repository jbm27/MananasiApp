/** Loose fibre removed from stock on the Stock page (write-off / correction). */

import { roundKg } from './fibreFinishing.js'
import { canonicalizeFibreStockCode, normalizeBatchNumber } from './stockCodes.js'

const LOOSE_STOCK_CODE = /-(UBR|BRS|TOW|PPUR|PUR|CUT\d+)$/

export function isLooseFibreStockCode(stockCode) {
  return LOOSE_STOCK_CODE.test(canonicalizeFibreStockCode(stockCode))
}

export function batchFromLooseStockCode(stockCode) {
  const code = canonicalizeFibreStockCode(stockCode)
  const parts = code.split('-')
  if (parts.length < 3) {
    return ''
  }
  return normalizeBatchNumber(`${parts[0]}-${parts[1]}`)
}

export function normalizeLooseStockDeletion(input, { onHandKg = 0 } = {}) {
  const date = String(input?.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: 'Choose the date for this stock deletion.' }
  }
  const stockCode = canonicalizeFibreStockCode(input?.stockCode)
  if (!isLooseFibreStockCode(stockCode)) {
    return { error: 'Only loose fibre stock codes can be deleted this way.' }
  }
  const quantityKg = Number(input?.quantityKg)
  if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
    return { error: 'Enter the kilograms to delete.' }
  }
  const available = Number(onHandKg)
  if (!Number.isFinite(available) || available <= 0) {
    return { error: `No ${stockCode} is on hand to delete.` }
  }
  const rounded = roundKg(quantityKg)
  if (rounded > Number(available.toFixed(1)) + 0.0001) {
    return {
      error: `Only ${Number(available.toFixed(1)).toLocaleString()} kg of ${stockCode} is on hand.`,
    }
  }
  const note = String(input?.note ?? '').trim()
  return {
    error: '',
    value: {
      date,
      stockCode,
      batchNumber: batchFromLooseStockCode(stockCode),
      stockForm: 'Loose',
      quantityKg: rounded,
      note,
    },
  }
}

export function applyStockDeletions(stockMap, stockDeletions = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  for (const deletion of stockDeletions ?? []) {
    const code = canonicalizeFibreStockCode(deletion?.stockCode)
    const kg = Number(deletion?.quantityKg) || 0
    if (!code || kg <= 0) {
      continue
    }
    if (!stockMap[code]) {
      stockMap[code] = {
        stockCode: code,
        batchNumber: normalizeBatchNumber(deletion.batchNumber || batchFromLooseStockCode(code)),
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

export function appendStockDeletionMovements(movements, stockDeletions = []) {
  for (const deletion of stockDeletions ?? []) {
    const kg = Number(deletion?.quantityKg) || 0
    const code = canonicalizeFibreStockCode(deletion?.stockCode)
    if (!code || kg <= 0) {
      continue
    }
    movements.push({
      id: `STK-DEL-${deletion.id}`,
      date: deletion.date,
      stockCode: code,
      stockForm: 'Loose',
      direction: 'out',
      quantityKg: kg,
      source: 'Stock',
      detail: deletion.note
        ? `Deleted stock · ${kg} kg · ${deletion.note}`
        : `Deleted stock · ${kg} kg`,
      reference: '',
    })
  }
  return movements
}
