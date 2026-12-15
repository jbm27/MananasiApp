/** Delete a stock table line (whole series), not a kg-as-bag-number range. */

import { isBaleHeldInStock } from './fibreFinishing.js'
import {
  effectiveSilageSerial,
  getSilageBagSeriesCode,
} from './silageCodes.js'
import { canonicalizeFibreStockCode } from './stockCodes.js'

function baleSerialFromCode(baleCode) {
  const serial = Number(String(baleCode ?? '').split('-').slice(-1)[0])
  return Number.isNaN(serial) ? 0 : serial
}

export function effectiveBaleSerial(record) {
  const serial = Number(baleSerialFromCode(record?.baleCode))
  if (!Number.isFinite(serial) || serial <= 0) {
    return 1
  }
  return serial
}

export function collectSilageSeriesRecords(silageRecords, seriesCode) {
  return (silageRecords ?? []).filter((record) => getSilageBagSeriesCode(record) === seriesCode)
}

export function collectHeldBaleSeriesRecords(balingRecords, seriesCode) {
  const canonical = canonicalizeFibreStockCode(seriesCode)
  return (balingRecords ?? []).filter(
    (record) =>
      isBaleHeldInStock(record) &&
      canonicalizeFibreStockCode(record.baleSeriesCode) === canonical,
  )
}

export function parseStockSerialRange(start, end) {
  const startN = Number(start)
  const endN = Number(end)
  if (!Number.isFinite(startN) || !Number.isFinite(endN) || startN < 1 || endN < startN) {
    return {
      ok: false,
      message: 'Enter a valid start and end number (start must be less than or equal to end).',
    }
  }
  return { ok: true, start: startN, end: endN }
}

function totalKgOf(records, field) {
  return Number(records.reduce((sum, record) => sum + (Number(record[field]) || 0), 0).toFixed(1))
}

function serialSpan(serials) {
  if (serials.length === 0) {
    return ''
  }
  const min = Math.min(...serials)
  const max = Math.max(...serials)
  return min === max ? String(min) : `${min} to ${max}`
}

export function describeMissingUnitRange({
  seriesCode,
  unit,
  records,
  start,
  end,
  totalKg,
}) {
  const count = records.length
  const kg = Number(totalKg ?? 0)
  if (count === 0) {
    return `No ${unit}s found in ${seriesCode} for numbers ${start} to ${end}.`
  }
  const usedKgAsEnd = Number(end) === Math.round(kg) && count !== Number(end)
  const kgHint = usedKgAsEnd ? ` ${kg} is kilograms, not ${unit} numbers.` : ''
  return `No ${unit}s found in ${seriesCode} for numbers ${start} to ${end}. ${seriesCode} has ${count} ${unit}${count === 1 ? '' : 's'} (numbers ${serialSpan(records.map((record) => record.serial))}, ${kg} kg).${kgHint}`
}

export function matchSilageLabelRange(silageRecords, seriesCode, start, end) {
  const range = parseStockSerialRange(start, end)
  if (!range.ok) {
    return {
      ok: false,
      message: 'Enter a valid start and end bag number (start must be less than or equal to end).',
    }
  }
  const seriesRecords = collectSilageSeriesRecords(silageRecords, seriesCode).map((record) => ({
    record,
    serial: effectiveSilageSerial(record),
  }))
  const matched = seriesRecords
    .filter((item) => item.serial >= range.start && item.serial <= range.end)
    .sort((left, right) => left.serial - right.serial)
    .map((item) => item.record)
  if (matched.length === 0) {
    return {
      ok: false,
      message: describeMissingUnitRange({
        seriesCode,
        unit: 'bag',
        records: seriesRecords,
        start: range.start,
        end: range.end,
        totalKg: totalKgOf(
          seriesRecords.map((item) => item.record),
          'massKg',
        ),
      }),
    }
  }
  return { ok: true, records: matched, start: range.start, end: range.end }
}

export function matchBaleLabelRange(balingRecords, seriesCode, start, end) {
  const range = parseStockSerialRange(start, end)
  if (!range.ok) {
    return {
      ok: false,
      message: 'Enter a valid start and end bale number (start must be less than or equal to end).',
    }
  }
  const seriesRecords = collectHeldBaleSeriesRecords(balingRecords, seriesCode).map((record) => ({
    record,
    serial: effectiveBaleSerial(record),
  }))
  const matched = seriesRecords
    .filter((item) => item.serial >= range.start && item.serial <= range.end)
    .sort((left, right) => left.serial - right.serial)
    .map((item) => item.record)
  if (matched.length === 0) {
    return {
      ok: false,
      message: describeMissingUnitRange({
        seriesCode,
        unit: 'bale',
        records: seriesRecords,
        start: range.start,
        end: range.end,
        totalKg: totalKgOf(
          seriesRecords.map((item) => item.record),
          'baleWeightKg',
        ),
      }),
    }
  }
  return { ok: true, records: matched, start: range.start, end: range.end }
}

function unusedStockCreationIds(recordsToRemove, remainingRecords) {
  const creationIds = [
    ...new Set(recordsToRemove.map((record) => record.stockCreationId).filter(Boolean)),
  ]
  return creationIds.filter(
    (creationId) => !remainingRecords.some((record) => record.stockCreationId === creationId),
  )
}

export function planStockLineDelete({
  stockForm,
  stockCode,
  silageRecords = [],
  balingRecords = [],
}) {
  if (stockForm === 'Silage') {
    const records = collectSilageSeriesRecords(silageRecords, stockCode)
    if (records.length === 0) {
      return { ok: false, message: `No silage bags found in ${stockCode}.` }
    }
    const removeIds = new Set(records.map((record) => String(record.id)).filter((id) => id && id !== 'undefined'))
    const remaining = silageRecords.filter((record) => !removeIds.has(String(record.id)))
    return {
      ok: true,
      stockForm: 'Silage',
      stockCode,
      records,
      recordIds: [...removeIds],
      collectionKey: 'silageRecords',
      stockCreationIds: unusedStockCreationIds(records, remaining),
      count: records.length,
      totalKg: totalKgOf(records, 'massKg'),
      unit: 'bag',
    }
  }

  if (stockForm === 'Baled') {
    const records = collectHeldBaleSeriesRecords(balingRecords, stockCode)
    if (records.length === 0) {
      return { ok: false, message: `No bales found in ${stockCode}.` }
    }
    const removeIds = new Set(records.map((record) => String(record.id)).filter((id) => id && id !== 'undefined'))
    const remaining = balingRecords.filter((record) => !removeIds.has(String(record.id)))
    return {
      ok: true,
      stockForm: 'Baled',
      stockCode,
      records,
      recordIds: [...removeIds],
      collectionKey: 'balingRecords',
      stockCreationIds: unusedStockCreationIds(records, remaining),
      count: records.length,
      totalKg: totalKgOf(records, 'baleWeightKg'),
      unit: 'bale',
    }
  }

  return {
    ok: false,
    message: 'Only baled fibre or silage stock lines can be deleted from this table.',
  }
}
