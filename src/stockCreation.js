/** Stock added directly on the stock page, outside production. */

import {
  cardedGrade,
  cardedStockRoot,
  normalizeCardingBaleWeights,
  parseFibreLength,
  roundKg,
} from './fibreFinishing.js'
import { buildSilageSeriesCode } from './silageCodes.js'
import { buildBaleSeriesCode, buildStockCode, canonicalizeFibreStockCode, normalizeBatchNumber } from './stockCodes.js'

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

export function applyStockCreations(stockMap, stockCreations = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  for (const creation of stockCreations ?? []) {
    if (creation?.stockForm !== 'Loose') {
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
    const count = Number(creation.baleCount) || creation.bales?.length || 0
    const unit =
      creation.stockForm === 'Silage' ? 'bag' : creation.stockForm === 'Loose' ? '' : 'bale'
    const countLabel =
      count > 0 && unit ? `${count} ${unit}${count === 1 ? '' : 's'}` : `${kg} kg`
    movements.push({
      id: `STK-IN-${creation.id}`,
      date: creation.date,
      stockCode: canonicalizeFibreStockCode(creation.stockCode),
      stockForm: creation.stockForm,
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
