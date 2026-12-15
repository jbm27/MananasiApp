/** Bag/bale serials are the number after the series code, not kilograms. */

import { isBaleHeldInStock } from './fibreFinishing.js'
import {
  effectiveSilageSerial,
  getSilageBagSeriesCode,
} from './silageCodes.js'
import { canonicalizeFibreStockCode } from './stockCodes.js'

export function parseTrailingSerial(code) {
  const serial = Number(String(code ?? '').split('-').slice(-1)[0])
  return Number.isFinite(serial) && !Number.isNaN(serial) ? serial : 0
}

export function baleCodeHasSerialSuffix(baleCode, seriesCode) {
  const code = String(baleCode ?? '')
  const series = canonicalizeFibreStockCode(seriesCode ?? '')
  return Boolean(series && code.startsWith(`${series}-`))
}

export function effectiveBaleSerial(record) {
  const code = String(record?.baleCode ?? '')
  const series = canonicalizeFibreStockCode(record?.baleSeriesCode ?? '')
  if (!baleCodeHasSerialSuffix(code, series)) {
    return 1
  }
  const serial = parseTrailingSerial(code)
  if (!Number.isFinite(serial) || serial <= 0) {
    return 1
  }
  return serial
}

export function formatSerialRanges(serials) {
  const nums = [...new Set((serials ?? []).filter((value) => Number.isFinite(value)))].sort(
    (left, right) => left - right,
  )
  if (nums.length === 0) {
    return ''
  }
  const parts = []
  let start = nums[0]
  let prev = nums[0]
  for (let index = 1; index <= nums.length; index += 1) {
    const value = nums[index]
    if (value === prev + 1) {
      prev = value
      continue
    }
    parts.push(start === prev ? String(start) : `${start} to ${prev}`)
    start = value
    prev = value
  }
  return parts.join(', ')
}

export function nextSerial(serials) {
  const nums = (serials ?? []).filter((value) => Number.isFinite(value) && value > 0)
  return nums.length > 0 ? Math.max(...nums) + 1 : 1
}

export function nextBaleSerial(balingRecords, seriesCode) {
  const canonical = canonicalizeFibreStockCode(seriesCode)
  return nextSerial(
    (balingRecords ?? [])
      .filter((record) => canonicalizeFibreStockCode(record.baleSeriesCode) === canonical)
      .map(effectiveBaleSerial),
  )
}

export function nextSilageSerial(silageRecords, seriesCode) {
  return nextSerial(
    (silageRecords ?? [])
      .filter((record) => getSilageBagSeriesCode(record) === seriesCode)
      .map(effectiveSilageSerial),
  )
}

export function notOnHandReason(record) {
  if (record?.purificationReceiptId) {
    return 'broken for purification'
  }
  return 'not on hand'
}

export function describeMissingSerialNote(missing) {
  if (!missing?.length) {
    return ''
  }
  const byReason = new Map()
  for (const item of missing) {
    const reason = item.reason || 'not on hand'
    const list = byReason.get(reason) ?? []
    list.push(item.serial)
    byReason.set(reason, list)
  }
  const parts = []
  for (const [reason, serials] of byReason) {
    const range = formatSerialRanges(serials)
    const singular = serials.length === 1
    if (reason === 'broken for purification') {
      parts.push(
        singular
          ? `Number ${range} is not on hand — it was broken for purification.`
          : `Numbers ${range} are not on hand — they were broken for purification.`,
      )
    } else {
      parts.push(
        singular ? `Number ${range} is not on hand.` : `Numbers ${range} are not on hand.`,
      )
    }
  }
  return parts.join(' ')
}

export function annotateBaleRecords(balingRecords, seriesCode) {
  const canonical = canonicalizeFibreStockCode(seriesCode)
  return (balingRecords ?? [])
    .filter((record) => canonicalizeFibreStockCode(record.baleSeriesCode) === canonical)
    .map((record) => {
      const held = isBaleHeldInStock(record)
      return {
        record,
        serial: effectiveBaleSerial(record),
        held,
        reason: held ? '' : notOnHandReason(record),
      }
    })
}

export function annotateSilageRecords(silageRecords, seriesCode) {
  return (silageRecords ?? [])
    .filter((record) => getSilageBagSeriesCode(record) === seriesCode)
    .map((record) => ({
      record,
      serial: effectiveSilageSerial(record),
      held: true,
      reason: '',
    }))
}

export function heldSerials(annotated) {
  return [...new Set((annotated ?? []).filter((item) => item.held).map((item) => item.serial))].sort(
    (left, right) => left - right,
  )
}

export function heldBaleSerials(balingRecords, seriesCode) {
  return heldSerials(annotateBaleRecords(balingRecords, seriesCode))
}

export function heldSilageSerials(silageRecords, seriesCode) {
  return heldSerials(annotateSilageRecords(silageRecords, seriesCode))
}

export function defaultSerialRange(held) {
  if (!held?.length) {
    return { start: '', end: '' }
  }
  return { start: String(held[0]), end: String(held[held.length - 1]) }
}

export function resolveSerialRangeInput(stored, held) {
  const defaults = defaultSerialRange(held)
  return {
    start: stored?.start ?? defaults.start,
    end: stored?.end ?? defaults.end,
  }
}

export function serialInputIsPrefix(value, held) {
  const raw = String(value ?? '')
  if (raw.trim() === '') {
    return true
  }
  return (held ?? []).some((serial) => String(serial).startsWith(raw))
}

export function snapToHeldSerial(value, held, role = 'start') {
  if (value === undefined || value === null || String(value).trim() === '') {
    return ''
  }
  const serial = Number(value)
  if ((held ?? []).includes(serial)) {
    return String(serial)
  }
  if (!held?.length) {
    return ''
  }
  if (role === 'end') {
    const previous = [...held].reverse().find((item) => item <= serial)
    return String(previous ?? held[0])
  }
  const next = held.find((item) => item >= serial)
  return String(next ?? held[held.length - 1])
}

export function reasonForSerial(annotated, serial) {
  return (annotated ?? []).find((item) => item.serial === serial && !item.held)?.reason || 'not on hand'
}

export function describeUnheldEndpoint({ serial, unit, seriesCode, held, reason }) {
  const broken =
    reason === 'broken for purification' ? ' — it was broken for purification' : ''
  const available = held?.length
    ? ` On-hand numbers: ${formatSerialRanges(held)}.`
    : ` No ${unit}s are on hand.`
  return `${unit.charAt(0).toUpperCase()}${unit.slice(1)} ${serial} is not on hand in ${seriesCode}${broken}.${available}`
}

export function inspectHeldSerialRange(annotated, start, end) {
  const missing = []
  const heldInRange = annotated
    .filter((item) => item.held && item.serial >= start && item.serial <= end)
    .sort((left, right) => left.serial - right.serial)
  for (let serial = start; serial <= end; serial += 1) {
    const atSerial = annotated.filter((item) => item.serial === serial)
    if (!atSerial.some((item) => item.held)) {
      const used = atSerial.find((item) => !item.held)
      missing.push({
        serial,
        reason: used ? used.reason : 'not on hand',
      })
    }
  }
  return {
    heldInRange,
    records: heldInRange.map((item) => item.record),
    onHandSerials: heldInRange.map((item) => item.serial),
    missing,
    expectedCount: end - start + 1,
  }
}
