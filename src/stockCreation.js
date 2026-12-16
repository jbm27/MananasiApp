/** Stock added directly on the stock page, outside production. */

import {
  cardedGrade,
  cardedStockRoot,
  normalizeCardingBaleWeights,
  parseFibreLength,
  roundKg,
} from './fibreFinishing.js'
import { buildSilageBagCode, buildSilageSeriesCode } from './silageCodes.js'
import { buildBaleCode, buildBaleSeriesCode, buildStockCode, canonicalizeFibreStockCode, normalizeBatchNumber } from './stockCodes.js'
import { nextBaleSerial, nextSilageSerial } from './stockSerials.js'

export const LOOSE_STOCK_GRADES = ['UBR', 'BRS', 'TOW', 'PPUR', 'PUR', 'CUT']
export const BALED_STOCK_GRADES = ['UBR', 'BRS', 'TOW']

function readBatchNumber(value) {
  const batchNumber = normalizeBatchNumber(value)
  if (!/^\d{4}-\d{3}$/.test(batchNumber)) {
    return ''
  }
  return batchNumber
}

export function normalizeStockCreation(input) {
  const date = String(input?.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: 'Choose the date for this stock.' }
  }
  const batchNumber = readBatchNumber(input?.batchNumber)
  if (!batchNumber) {
    return { error: 'Enter the batch as a year and field, for example 2026-024.' }
  }
  const note = String(input?.note ?? '').trim()
  const stockForm = String(input?.stockForm ?? '')

  if (stockForm === 'Loose') {
    let grade = String(input?.grade ?? '').trim().toUpperCase()
    if (grade === 'CUT') {
      const length = parseFibreLength(input?.fibreLength)
      if (length == null) {
        return { error: 'Enter the cut length in millimetres, for example 40.' }
      }
      grade = `CUT${length}`
    }
    if (!LOOSE_STOCK_GRADES.includes(grade) && !/^CUT\d+$/.test(grade)) {
      return { error: 'Choose the fibre grade.' }
    }
    const quantityKg = Number(input?.quantityKg)
    if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
      return { error: 'Enter the kilograms to add.' }
    }
    return {
      error: '',
      value: {
        date,
        batchNumber,
        stockForm: 'Loose',
        grade,
        quantityKg: roundKg(quantityKg),
        baleCount: 0,
        stockCode: buildStockCode(batchNumber, grade),
        bales: [],
        note,
      },
    }
  }

  if (stockForm === 'Baled') {
    const grade = String(input?.grade ?? '').trim().toUpperCase()
    if (!BALED_STOCK_GRADES.includes(grade)) {
      return { error: 'Baled stock is unbrushed (UBR), brushed (BRS), or TOW.' }
    }
    const baleWeightKg = Number(input?.baleWeightKg)
    const baleCount = Number(input?.baleCount)
    if (!Number.isFinite(baleWeightKg) || baleWeightKg <= 0) {
      return { error: 'Enter the weight of each bale.' }
    }
    if (!Number.isInteger(baleCount) || baleCount < 1 || baleCount > 500) {
      return { error: 'Enter how many bales to create, from 1 to 500.' }
    }
    const sourceStockCode = buildStockCode(batchNumber, grade)
    return {
      error: '',
      value: {
        date,
        batchNumber,
        stockForm: 'Baled',
        grade,
        baleWeightKg: roundKg(baleWeightKg),
        baleCount,
        quantityKg: roundKg(baleWeightKg * baleCount),
        stockCode: buildBaleSeriesCode(sourceStockCode, baleWeightKg),
        sourceStockCode,
        bales: [],
        note,
      },
    }
  }

  if (stockForm === 'Carded') {
    const length = parseFibreLength(input?.fibreLength)
    if (length == null) {
      return { error: 'Enter the fibre length in millimetres, for example 40.' }
    }
    const parsed = normalizeCardingBaleWeights(input?.baleWeights, batchNumber, length)
    if (parsed.error) {
      return { error: parsed.error }
    }
    return {
      error: '',
      value: {
        date,
        batchNumber,
        stockForm: 'Carded',
        grade: cardedGrade(length),
        fibreLength: length,
        quantityKg: parsed.outputKg,
        baleCount: parsed.bales.length,
        stockCode: cardedStockRoot(batchNumber, length),
        bales: parsed.bales,
        note,
      },
    }
  }

  if (stockForm === 'Silage') {
    const dryMatterPercent = Number(input?.dryMatterPercent)
    if (dryMatterPercent !== 25 && dryMatterPercent !== 35) {
      return { error: 'Choose silage dry matter, 25 or 35.' }
    }
    const massKg = Number(input?.massKg)
    const bagCount = Number(input?.baleCount)
    if (!Number.isFinite(massKg) || massKg <= 0) {
      return { error: 'Enter the weight of each bag.' }
    }
    if (!Number.isInteger(bagCount) || bagCount < 1 || bagCount > 500) {
      return { error: 'Enter how many bags to create, from 1 to 500.' }
    }
    return {
      error: '',
      value: {
        date,
        batchNumber,
        stockForm: 'Silage',
        grade: `SLG${dryMatterPercent}`,
        dryMatterPercent,
        massKg: roundKg(massKg),
        baleCount: bagCount,
        quantityKg: roundKg(massKg * bagCount),
        stockCode: buildSilageSeriesCode(batchNumber, massKg, dryMatterPercent),
        bales: [],
        note,
      },
    }
  }

  return { error: 'Choose loose fibre, baled fibre, carded bales, or silage.' }
}

const LOOSE_STOCK_CODE = /-(UBR|BRS|TOW|PPUR|PUR|CUT\d+)$/
const BALED_STOCK_CODE = /-(UBR|BRS|TOW)-\d+$/
const CARDED_STOCK_CODE = /-(CAR\d+)$/

/**
 * How created stock should sit on the dashboard. Movements already list every
 * creation; the on-hand ledger used to require stockForm === 'Loose' exactly, so
 * a missing or differently cased form showed in movements and not on the cards.
 */
export function classifyStockCreationForm(creation) {
  const form = String(creation?.stockForm ?? '').trim().toLowerCase()
  if (form === 'loose' || form === 'baled' || form === 'carded' || form === 'silage') {
    return `${form.charAt(0).toUpperCase()}${form.slice(1)}`
  }
  const code = canonicalizeFibreStockCode(creation?.stockCode)
  if (!code) {
    return ''
  }
  if (code.split('-').some((part) => part === 'SLG' || part.startsWith('SLG'))) {
    return 'Silage'
  }
  if (BALED_STOCK_CODE.test(code)) {
    return 'Baled'
  }
  if (CARDED_STOCK_CODE.test(code) || (Array.isArray(creation?.bales) && creation.bales.length > 0)) {
    return 'Carded'
  }
  if (LOOSE_STOCK_CODE.test(code)) {
    return 'Loose'
  }
  return ''
}

/** On-hand kg for a loose code from options or catalog rows (0 if missing/empty). */
export function looseOnHandKg(rows, stockCode) {
  const code = canonicalizeFibreStockCode(stockCode)
  if (!code) {
    return 0
  }
  const row = (rows ?? []).find((item) => canonicalizeFibreStockCode(item?.stockCode) === code)
  const kg = Number(row?.totalKg)
  return Number.isFinite(kg) && kg > 0 ? Number(kg.toFixed(1)) : 0
}

/**
 * Projected loose on-hand after a create. Matches applyStockCreations: production
 * overdraw is floored at 0 before the created kilograms are added.
 */
export function projectLooseOnHandAfterCreate(currentKg, quantityKg) {
  const current = Number(currentKg)
  const qty = Number(quantityKg)
  if (!Number.isFinite(qty) || qty <= 0) {
    return Number.isFinite(current) && current > 0 ? Number(current.toFixed(1)) : 0
  }
  const floored = Number.isFinite(current) && current > 0 ? current : 0
  return Number((floored + qty).toFixed(1))
}

export function describeLooseStockCreateEffect(stockCode, beforeKg, quantityKg) {
  const code = canonicalizeFibreStockCode(stockCode)
  const qty = Number(quantityKg)
  if (!code || !Number.isFinite(qty) || qty <= 0) {
    return ''
  }
  const before = Number.isFinite(Number(beforeKg)) && Number(beforeKg) > 0 ? Number(Number(beforeKg).toFixed(1)) : 0
  const after = projectLooseOnHandAfterCreate(before, qty)
  return `On hand for ${code}: ${before.toLocaleString()} → ${after.toLocaleString()} kg. If the stock page shows less than ${after.toLocaleString()} kg afterward, check movements for carding or other outs on the same code.`
}

export function applyStockCreations(stockMap, stockCreations = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  for (const creation of stockCreations ?? []) {
    if (classifyStockCreationForm(creation) !== 'Loose') {
      continue
    }
    const code = canonicalizeFibreStockCode(creation.stockCode)
    const kg = Number(creation.quantityKg) || 0
    if (!code || kg <= 0) {
      continue
    }
    if (!stockMap[code]) {
      stockMap[code] = {
        stockCode: code,
        batchNumber: normalizeBatchNumber(creation.batchNumber),
        totalKg: 0,
        movements: 0,
      }
    }
    // Create stock is an opening or correction, not a production record. A
    // production overdraw of the same code (baling or issues past drying)
    // must not swallow the created kilograms — otherwise the dashboard hides
    // the row because on-hand is still <= 0.
    if (stockMap[code].totalKg < 0) {
      stockMap[code].totalKg = 0
    }
    stockMap[code].totalKg += kg
    if (countMovements) {
      stockMap[code].movements = Number(stockMap[code].movements ?? 0) + 1
    }
  }
}

export function appendStockCreationMovements(movements, stockCreations = []) {
  for (const creation of stockCreations ?? []) {
    const kg = Number(creation?.quantityKg) || 0
    if (!creation?.stockCode || kg <= 0) {
      continue
    }
    const stockForm = classifyStockCreationForm(creation) || creation.stockForm
    const count = Number(creation.baleCount) || creation.bales?.length || 0
    const unit =
      stockForm === 'Silage' ? 'bag' : stockForm === 'Loose' ? '' : 'bale'
    const countLabel =
      count > 0 && unit ? `${count} ${unit}${count === 1 ? '' : 's'}` : `${kg} kg`
    movements.push({
      id: `STK-IN-${creation.id}`,
      date: creation.date,
      stockCode: canonicalizeFibreStockCode(creation.stockCode),
      stockForm,
      direction: 'in',
      quantityKg: kg,
      source: 'Stock',
      detail: creation.note
        ? `Created stock · ${countLabel} · ${creation.note}`
        : `Created stock · ${countLabel}`,
      reference: '',
    })
  }
  return movements
}

export function buildCreatedBalingRecords(creation, balingRecords = []) {
  const seriesCode = canonicalizeFibreStockCode(creation.stockCode)
  let serial = nextBaleSerial(balingRecords, seriesCode)
  return Array.from({ length: creation.baleCount }, (_, index) => {
    const baleCode = buildBaleCode(creation.sourceStockCode, creation.baleWeightKg, serial)
    serial += 1
    return {
      id: `${creation.id}-BAL-${index + 1}`,
      date: creation.date,
      batchNumber: creation.batchNumber,
      machine: '',
      sourceStockCode: creation.sourceStockCode,
      baleWeightKg: creation.baleWeightKg,
      baleSeriesCode: seriesCode,
      baleCode,
      stockCreationId: creation.id,
      supervisorIds: [],
      supervisorNames: [],
      balerIds: [],
      balerNames: [],
    }
  })
}

export function buildCreatedSilageRecords(creation, silageRecords = []) {
  const seriesCode = creation.stockCode
  let serial = nextSilageSerial(silageRecords, seriesCode)
  return Array.from({ length: creation.baleCount }, (_, index) => {
    const bagCode = buildSilageBagCode(
      creation.batchNumber,
      creation.massKg,
      serial,
      creation.dryMatterPercent,
    )
    serial += 1
    return {
      id: `${creation.id}-SLG-${index + 1}`,
      date: creation.date,
      batchNumber: creation.batchNumber,
      massKg: creation.massKg,
      dryMatterPercent: creation.dryMatterPercent,
      bagCode,
      stockCreationId: creation.id,
      supervisorId: '',
      supervisorName: '',
      operatorIds: [],
      operatorNames: [],
    }
  })
}
