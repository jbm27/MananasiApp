/** Plan stock deletes. Start/end are bag or bale serials, not kilograms. */

import { isBaleHeldInStock } from './fibreFinishing.js'
import { getSilageBagSeriesCode } from './silageCodes.js'
import { canonicalizeFibreStockCode } from './stockCodes.js'
import {
  annotateBaleRecords,
  annotateSilageRecords,
  describeMissingSerialNote,
  describeUnheldEndpoint,
  effectiveBaleSerial,
  formatSerialRanges,
  heldSerials,
  inspectHeldSerialRange,
  reasonForSerial,
} from './stockSerials.js'

export { effectiveBaleSerial }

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

export function isEmptyStockSerialRange(start, end) {
  const startEmpty = start === undefined || start === null || String(start).trim() === ''
  const endEmpty = end === undefined || end === null || String(end).trim() === ''
  return startEmpty && endEmpty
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
  return formatSerialRanges(serials)
}

export function describeMissingUnitRange({
  seriesCode,
  unit,
  records,
  start,
  end,
  totalKg,
  missing = [],
}) {
  const count = records.length
  const kg = Number(totalKg ?? 0)
  const gapNote = describeMissingSerialNote(missing)
  if (count === 0) {
    const empty = `No ${unit}s found in ${seriesCode} for numbers ${start} to ${end}.`
    return gapNote ? `${empty} ${gapNote}` : empty
  }
  const usedKgAsEnd = Number(end) === Math.round(kg) && count !== Number(end)
  const kgHint = usedKgAsEnd ? ` ${kg} is kilograms, not ${unit} numbers.` : ''
  return `No ${unit}s found in ${seriesCode} for numbers ${start} to ${end}. ${seriesCode} has ${count} ${unit}${count === 1 ? '' : 's'} (numbers ${serialSpan(records.map((record) => record.serial))}, ${kg} kg).${kgHint}${gapNote ? ` ${gapNote}` : ''}`
}

function matchAnnotatedRange({
  annotated,
  seriesCode,
  unit,
  start,
  end,
  kgField,
  invalidMessage,
}) {
  const range = parseStockSerialRange(start, end)
  if (!range.ok) {
    return { ok: false, message: invalidMessage }
  }
  const held = heldSerials(annotated)
  if (!held.includes(range.start)) {
    return {
      ok: false,
      message: describeUnheldEndpoint({
        serial: range.start,
        unit,
        seriesCode,
        held,
        reason: reasonForSerial(annotated, range.start),
      }),
    }
  }
  if (!held.includes(range.end)) {
    return {
      ok: false,
      message: describeUnheldEndpoint({
        serial: range.end,
        unit,
        seriesCode,
        held,
        reason: reasonForSerial(annotated, range.end),
      }),
    }
  }
  const inspected = inspectHeldSerialRange(annotated, range.start, range.end)
  if (inspected.records.length === 0) {
    return {
      ok: false,
      message: describeMissingUnitRange({
        seriesCode,
        unit,
        records: annotated,
        start: range.start,
        end: range.end,
        totalKg: totalKgOf(
          annotated.map((item) => item.record),
          kgField,
        ),
        missing: inspected.missing,
      }),
      missingSerials: inspected.missing,
    }
  }
  return {
    ok: true,
    records: inspected.records,
    start: range.start,
    end: range.end,
    onHandSerials: inspected.onHandSerials,
    missingSerials: inspected.missing,
    expectedCount: inspected.expectedCount,
  }
}

export function matchSilageLabelRange(silageRecords, seriesCode, start, end) {
  return matchAnnotatedRange({
    annotated: annotateSilageRecords(silageRecords, seriesCode),
    seriesCode,
    unit: 'bag',
    start,
    end,
    kgField: 'massKg',
    invalidMessage: 'Enter a valid start and end bag number (start must be less than or equal to end).',
  })
}

export function matchBaleLabelRange(balingRecords, seriesCode, start, end) {
  return matchAnnotatedRange({
    annotated: annotateBaleRecords(balingRecords, seriesCode),
    seriesCode,
    unit: 'bale',
    start,
    end,
    kgField: 'baleWeightKg',
    invalidMessage: 'Enter a valid start and end bale number (start must be less than or equal to end).',
  })
}

function unusedStockCreationIds(recordsToRemove, remainingRecords) {
  const creationIds = [
    ...new Set(recordsToRemove.map((record) => record.stockCreationId).filter(Boolean)),
  ]
  return creationIds.filter(
    (creationId) => !remainingRecords.some((record) => record.stockCreationId === creationId),
  )
}

function unitWord(unit, count) {
  return `${unit}${count === 1 ? '' : 's'}`
}

export function describeStockDeleteConfirm(plan) {
  if (!plan?.ok) {
    return ''
  }
  const units = unitWord(plan.unit, plan.count)
  if (plan.mode !== 'range') {
    return `Permanently delete this stock line? ${plan.count} ${units}, ${plan.totalKg} kg of ${plan.stockCode} still on hand will be removed.`
  }
  if (!plan.missingSerials?.length) {
    return `Permanently delete ${plan.count} ${units} (${plan.totalKg} kg) from ${plan.stockCode} (numbers ${plan.start} to ${plan.end})?`
  }
  const expected = plan.expectedCount ?? plan.end - plan.start + 1
  const expectedUnits = unitWord(plan.unit, expected)
  const expectedKg = Number(((plan.unitKg || 0) * expected).toFixed(1))
  const onHand = formatSerialRanges(plan.onHandSerials)
  const gapNote = describeMissingSerialNote(plan.missingSerials)
  return `Numbers ${plan.start} to ${plan.end} would be ${expected} ${expectedUnits} (${expectedKg} kg) if every serial were on hand. ${plan.count} ${units} (${plan.totalKg} kg) are still on hand in ${plan.stockCode} (numbers ${onHand}). ${gapNote} Permanently delete those ${plan.count} ${units}?`
}

function formConfig(stockForm) {
  if (stockForm === 'Silage') {
    return {
      stockForm: 'Silage',
      collectionKey: 'silageRecords',
      kgField: 'massKg',
      unit: 'bag',
      matcher: matchSilageLabelRange,
      collect: collectSilageSeriesRecords,
      emptyMessage: (stockCode) => `No silage bags found in ${stockCode}.`,
    }
  }
  if (stockForm === 'Baled') {
    return {
      stockForm: 'Baled',
      collectionKey: 'balingRecords',
      kgField: 'baleWeightKg',
      unit: 'bale',
      matcher: matchBaleLabelRange,
      collect: collectHeldBaleSeriesRecords,
      emptyMessage: (stockCode) => `No bales found in ${stockCode}.`,
    }
  }
  return null
}

function buildDeletePlan({ config, stockCode, records, allRecords, mode, start, end, match }) {
  const removeIds = new Set(
    records.map((record) => String(record.id)).filter((id) => id && id !== 'undefined'),
  )
  const remaining = allRecords.filter((record) => !removeIds.has(String(record.id)))
  const totalKg = totalKgOf(records, config.kgField)
  return {
    ok: true,
    stockForm: config.stockForm,
    stockCode,
    mode,
    start: mode === 'range' ? start : undefined,
    end: mode === 'range' ? end : undefined,
    records,
    recordIds: [...removeIds],
    collectionKey: config.collectionKey,
    stockCreationIds: unusedStockCreationIds(records, remaining),
    count: records.length,
    totalKg,
    unitKg: records.length ? Number((totalKg / records.length).toFixed(1)) : 0,
    unit: config.unit,
    onHandSerials: match?.onHandSerials,
    missingSerials: match?.missingSerials ?? [],
    expectedCount: match?.expectedCount,
  }
}

export function planStockLineDelete({
  stockForm,
  stockCode,
  silageRecords = [],
  balingRecords = [],
  start,
  end,
}) {
  const config = formConfig(stockForm)
  if (!config) {
    return {
      ok: false,
      message: 'Only baled fibre or silage stock lines can be deleted from this table.',
    }
  }

  const allRecords = stockForm === 'Silage' ? silageRecords : balingRecords
  const emptyRange = isEmptyStockSerialRange(start, end)

  if (!emptyRange) {
    const matched = config.matcher(allRecords, stockCode, start, end)
    if (!matched.ok) {
      return matched
    }
    return buildDeletePlan({
      config,
      stockCode,
      records: matched.records,
      allRecords,
      mode: 'range',
      start: matched.start,
      end: matched.end,
      match: matched,
    })
  }

  const records = config.collect(allRecords, stockCode)
  if (records.length === 0) {
    return { ok: false, message: config.emptyMessage(stockCode) }
  }
  return buildDeletePlan({
    config,
    stockCode,
    records,
    allRecords,
    mode: 'line',
  })
}

export function describeLabelRangeStatus(result, seriesCode, unit) {
  if (!result?.ok) {
    return result?.message ?? ''
  }
  const noun = unit === 'bag' ? 'bags' : 'bales'
  let text = `Generated ${result.records.length} label(s) for ${seriesCode} (${noun} ${result.start} to ${result.end}).`
  const gapNote = describeMissingSerialNote(result.missingSerials)
  if (gapNote) {
    text = `${text} ${gapNote}`
  }
  return text
}
