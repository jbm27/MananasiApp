/** Purification runs and carding shifts, and the stock they move. */

import { buildStockCode, canonicalizeFibreStockCode } from './stockCodes.js'

export const SHIFT_NUMBERS = [1, 2, 3]

export function formatDisplayDate(isoDate) {
  const [year, month, day] = String(isoDate ?? '').split('-')
  if (!year || !month || !day) {
    return String(isoDate ?? '')
  }
  return `${day}/${month}/${year}`
}

export function normalizeBatchNumber(batchNumber) {
  const [yearPart, fieldPart] = String(batchNumber ?? '').split('-')
  const year = Number(yearPart)
  const field = Number(fieldPart)
  if (Number.isNaN(year) || Number.isNaN(field)) {
    return String(batchNumber ?? '')
  }
  return `${year}-${String(field).padStart(3, '0')}`
}

export function parseShiftNumber(value) {
  const shift = Number(value)
  if (!Number.isInteger(shift) || shift < 1 || shift > SHIFT_NUMBERS.length) {
    return null
  }
  return shift
}

/** Whole-number length written after CAR, for example 80 → CAR80. */
export function parseFibreLength(value) {
  const length = Number(value)
  if (!Number.isInteger(length) || length < 1 || length > 999) {
    return null
  }
  return length
}

export function roundKg(value) {
  return Number(Number(value).toFixed(1))
}

export function efficiencyRatio(inputKg, outputKg) {
  const input = Number(inputKg)
  const output = Number(outputKg)
  if (!(input > 0) || !Number.isFinite(output) || output < 0) {
    return null
  }
  return Number((output / input).toFixed(3))
}

export function formatEfficiencyRatio(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—'
  }
  return Number(value).toFixed(3)
}

export const CARDING_SHIFT_HOURS = 8

export function cardingUptimeRatio(runtimeHours) {
  const hours = Number(runtimeHours)
  if (!(hours > 0)) {
    return null
  }
  return hours / CARDING_SHIFT_HOURS
}

export function formatCardingUptime(runtimeHours) {
  const ratio = cardingUptimeRatio(runtimeHours)
  if (ratio == null) {
    return '—'
  }
  return `${Number((ratio * 100).toFixed(1))}%`
}

export function formatUptimeRatio(ratio) {
  if (ratio == null || Number.isNaN(Number(ratio))) {
    return '—'
  }
  return `${Number((Number(ratio) * 100).toFixed(1))}%`
}

export function cardingProductionRate(outputKg, runtimeHours) {
  const hours = Number(runtimeHours)
  const output = Number(outputKg)
  if (!(hours > 0) || !Number.isFinite(output) || output < 0) {
    return null
  }
  return output / hours
}

export function formatCardingProductionRate(outputKg, runtimeHours) {
  const rate = cardingProductionRate(outputKg, runtimeHours)
  if (rate == null) {
    return '—'
  }
  return `${Number(rate.toFixed(1)).toLocaleString()} kg/h`
}

export function formatProductionRate(kgPerHour) {
  if (kgPerHour == null || Number.isNaN(Number(kgPerHour))) {
    return '—'
  }
  return `${Number(Number(kgPerHour).toFixed(1)).toLocaleString()} kg/h`
}

export function formatCardingRuntimeHours(runtimeHours) {
  const hours = Number(runtimeHours)
  if (!(hours > 0)) {
    return '—'
  }
  return Number(hours.toFixed(1)).toLocaleString()
}

export function formatFibreLengthMm(fibreLength) {
  const length = parseFibreLength(fibreLength)
  if (length == null) {
    return '—'
  }
  return `${length}mm`
}

/** Carding discarded fibre is recorded as TOW once the bags are emptied and weighed. */
export function usesCardingTowRecording(line) {
  return line != null && Object.prototype.hasOwnProperty.call(line, 'towKg')
}

/** CUT stock issued for a carding line: out + TOW once TOW is recorded, else legacy fibre-in. */
export function cardingCutIssuedKg(line) {
  if (!line) {
    return 0
  }
  if (usesCardingTowRecording(line)) {
    return roundKg((Number(line.outputKg) || 0) + (Number(line.towKg) || 0))
  }
  return Number(line.inputKg) || 0
}

export function cardingTowStockCode(batchNumber) {
  const batch = normalizeBatchNumber(batchNumber)
  if (!batch || !/^\d{4}-\d{3}$/.test(batch)) {
    return ''
  }
  return buildStockCode(batch, 'TOW')
}

export function isUbrLooseStockCode(stockCode) {
  return /-UBR$/.test(String(stockCode ?? '').trim())
}

export function isPpurLooseStockCode(stockCode) {
  return /-PPUR$/.test(String(stockCode ?? '').trim())
}

export function isPurificationSourceStockCode(stockCode) {
  return isPpurLooseStockCode(canonicalizeFibreStockCode(stockCode))
}

/** A bale still in baled stock. Received bales have been broken into PPUR. */
export function isBaleHeldInStock(record) {
  return Boolean(record) && !record.purificationReceiptId
}

export function isPurLooseStockCode(stockCode) {
  return /-PUR$/.test(String(stockCode ?? '').trim())
}

export function isTraditionalBaleSource(stockCode) {
  return /-(UBR|BRS|TOW)$/.test(String(stockCode ?? '').trim())
}

export function batchFromTraceableStockCode(stockCode) {
  const parts = String(stockCode ?? '').split('-')
  if (parts.length < 3) {
    return ''
  }
  return normalizeBatchNumber(`${parts[0]}-${parts[1]}`)
}

export function machineFromTraceableStockCode(stockCode) {
  const parts = String(stockCode ?? '').split('-')
  if (parts.length < 4) {
    return ''
  }
  const machineNumber = Number(parts[2])
  if (!Number.isInteger(machineNumber) || machineNumber <= 0) {
    return ''
  }
  return `D${machineNumber}`
}

export function purificationOutputStockCode(sourceStockCode) {
  const code = canonicalizeFibreStockCode(sourceStockCode)
  if (isPpurLooseStockCode(code)) {
    return code.replace(/-PPUR$/, '-PUR')
  }
  if (isUbrLooseStockCode(code)) {
    return code.replace(/-UBR$/, '-PUR')
  }
  return ''
}

export function ppurStockCode(batchNumber) {
  return buildStockCode(batchNumber, 'PPUR')
}

export function isReceivablePurificationStock(option) {
  const grade = String(option?.productSuffix ?? '')
  return (
    (option?.stockForm === 'Loose' || option?.stockForm === 'Baled') &&
    (grade === 'UBR' || grade === 'BRS') &&
    Number(option?.totalKg) > 0
  )
}

function baleSerialNumber(baleCode) {
  const serial = Number(String(baleCode ?? '').split('-').slice(-1)[0])
  return Number.isFinite(serial) ? serial : 0
}

export function balesAvailableForSeries(balingRecords, seriesCode) {
  const series = canonicalizeFibreStockCode(seriesCode)
  return (balingRecords ?? [])
    .filter(
      (record) =>
        isBaleHeldInStock(record) && canonicalizeFibreStockCode(record.baleSeriesCode) === series,
    )
    .sort((left, right) => baleSerialNumber(left.baleCode) - baleSerialNumber(right.baleCode))
}

/** Break the next whole bales in the series. Kilograms are the sum of those bale weights. */
export function selectBalesToBreak(balingRecords, seriesCode, baleCount) {
  const available = balesAvailableForSeries(balingRecords, seriesCode)
  const count = Number(baleCount)
  const series = canonicalizeFibreStockCode(seriesCode)
  if (!Number.isInteger(count) || count < 1) {
    return { error: 'Enter the number of bales received.', baleIds: [], quantityKg: 0, baleCount: 0 }
  }
  if (available.length === 0) {
    return { error: `No bales are available in ${series}.`, baleIds: [], quantityKg: 0, baleCount: 0 }
  }
  if (count > available.length) {
    return {
      error: `Only ${available.length} bale${available.length === 1 ? '' : 's'} available in ${series}.`,
      baleIds: [],
      quantityKg: 0,
      baleCount: 0,
    }
  }
  const taken = available.slice(0, count)
  const quantityKg = roundKg(
    taken.reduce((sum, record) => sum + (Number(record.baleWeightKg) || 0), 0),
  )
  return { error: '', baleIds: taken.map((record) => record.id), quantityKg, baleCount: count }
}

export function normalizePurificationReceipt(input, stockOption) {
  if (!input?.date) {
    return { error: 'Choose the date the stock was received.' }
  }
  if (!stockOption?.stockCode || (stockOption.stockForm !== 'Loose' && stockOption.stockForm !== 'Baled')) {
    return { error: 'Select unbrushed (UBR) or brushed (BRS) stock, loose or baled.' }
  }
  const grade = String(stockOption.productSuffix ?? '')
  if (grade !== 'UBR' && grade !== 'BRS') {
    return { error: 'Only unbrushed (UBR) or brushed (BRS) fibre can be received for purification.' }
  }
  const baled = stockOption.stockForm === 'Baled'
  const baleCount = Number(input?.baleCount)
  const quantityKg = Number(input?.quantityKg)
  if (baled) {
    if (!Number.isInteger(baleCount) || baleCount < 1) {
      return { error: 'Enter the number of bales received.' }
    }
  } else if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
    return { error: 'Enter the kilograms received.' }
  }
  const batchNumber =
    normalizeBatchNumber(stockOption.batchNumber) || batchFromTraceableStockCode(stockOption.stockCode)
  const outputStockCode = ppurStockCode(batchNumber)
  if (!isPpurLooseStockCode(outputStockCode)) {
    return { error: 'This stock has no batch, so it cannot be received as PPUR.' }
  }
  return {
    error: '',
    value: {
      date: input.date,
      sourceStockCode: canonicalizeFibreStockCode(stockOption.stockCode),
      sourceStockForm: stockOption.stockForm,
      sourceGrade: grade,
      batchNumber,
      baleCount: baled ? baleCount : 0,
      quantityKg: baled ? 0 : roundKg(quantityKg),
      outputStockCode,
    },
  }
}

export function cardedGrade(fibreLength) {
  const length = parseFibreLength(fibreLength)
  return length == null ? '' : `CAR${length}`
}

export function cutGrade(fibreLength) {
  const length = parseFibreLength(fibreLength)
  return length == null ? '' : `CUT${length}`
}

export function isCutLooseStockCode(stockCode) {
  return /-CUT\d+$/.test(String(stockCode ?? '').trim())
}

export function lengthFromCutStockCode(stockCode) {
  const match = String(stockCode ?? '')
    .trim()
    .toUpperCase()
    .match(/-CUT(\d+)$/)
  return match ? parseFibreLength(match[1]) : null
}

export function cutStockCode(batchNumber, fibreLength) {
  const grade = cutGrade(fibreLength)
  if (!batchNumber || !grade) {
    return ''
  }
  return `${normalizeBatchNumber(batchNumber)}-${grade}`
}

export function cutGradeFromStockCode(stockCode) {
  const match = String(stockCode ?? '')
    .toUpperCase()
    .match(/-(CUT\d+)$/)
  return match ? match[1] : ''
}

export function cardedOutputStockCode(sourceStockCode, fibreLength) {
  const code = canonicalizeFibreStockCode(sourceStockCode)
  const grade = cardedGrade(fibreLength)
  const length = parseFibreLength(fibreLength)
  if (!grade || length == null) {
    return ''
  }
  if (isCutLooseStockCode(code)) {
    if (lengthFromCutStockCode(code) !== length) {
      return ''
    }
    return code.replace(/-CUT\d+$/, `-${grade}`)
  }
  if (isPurLooseStockCode(code)) {
    return code.replace(/-PUR$/, `-${grade}`)
  }
  return ''
}

export function cardedStockRoot(batchNumber, fibreLength) {
  const grade = cardedGrade(fibreLength)
  if (!batchNumber || !grade) {
    return ''
  }
  return `${normalizeBatchNumber(batchNumber)}-${grade}`
}

export function cardedGradeFromStockCode(stockCode) {
  const match = String(stockCode ?? '')
    .toUpperCase()
    .match(/-(CAR\d+)(?:-[\d.]+)?$/)
  return match ? match[1] : ''
}

function formatCardedWeight(weightKg) {
  const weight = roundKg(weightKg)
  if (!Number.isFinite(weight) || weight <= 0) {
    return ''
  }
  return Number.isInteger(weight) ? String(weight) : String(weight)
}

/** 86 kg of 40 mm fibre from batch 2026-024 → 2026-024-CAR40-86 */
export function cardedBaleCode(batchNumber, fibreLength, weightKg) {
  const root = cardedStockRoot(batchNumber, fibreLength)
  const weight = formatCardedWeight(weightKg)
  if (!root || !weight) {
    return ''
  }
  return `${root}-${weight}`
}

export function lineHasCardedBales(line) {
  return Array.isArray(line?.bales) && line.bales.length > 0
}

export function normalizeCardingBaleWeights(weights, batchNumber, fibreLength) {
  const bales = []
  for (const raw of Array.isArray(weights) ? weights : []) {
    if (raw === '' || raw == null) {
      continue
    }
    const weight = Number(raw)
    if (!Number.isFinite(weight) || weight <= 0) {
      return { error: 'Each bale weight must be greater than zero.', bales: [], outputKg: 0 }
    }
    const weightKg = roundKg(weight)
    bales.push({
      weightKg,
      baleCode: cardedBaleCode(batchNumber, fibreLength, weightKg),
    })
  }
  if (bales.length === 0) {
    return { error: 'Enter the weight of each carded bale.', bales: [], outputKg: 0 }
  }
  return {
    error: '',
    bales,
    outputKg: roundKg(bales.reduce((sum, bale) => sum + bale.weightKg, 0)),
  }
}

function addCardedBales(map, stockCode, batchNumber, bales) {
  if (!stockCode || !Array.isArray(bales) || bales.length === 0) {
    return
  }
  if (!map.has(stockCode)) {
    map.set(stockCode, {
      stockCode,
      batchNumber: normalizeBatchNumber(batchNumber),
      totalKg: 0,
      stockForm: 'Carded',
      quantityLabel: 0,
    })
  }
  const row = map.get(stockCode)
  for (const bale of bales) {
    row.totalKg += Number(bale.weightKg) || 0
    row.quantityLabel += 1
  }
}

export function collectCardedStockRows(shifts = [], invoiceStockIssues = [], stockCreations = []) {
  const map = new Map()
  for (const shift of shifts ?? []) {
    for (const line of shift.lines ?? []) {
      if (!lineHasCardedBales(line)) {
        continue
      }
      addCardedBales(
        map,
        cardedStockRoot(line.batchNumber, shift.fibreLength),
        line.batchNumber,
        line.bales,
      )
    }
  }
  for (const creation of stockCreations ?? []) {
    const form = String(creation?.stockForm ?? '').trim().toLowerCase()
    const looksCarded =
      form === 'carded' ||
      (form !== 'loose' &&
        form !== 'baled' &&
        form !== 'silage' &&
        Array.isArray(creation?.bales) &&
        creation.bales.length > 0)
    if (!looksCarded) {
      continue
    }
    addCardedBales(map, creation.stockCode, creation.batchNumber, creation.bales)
  }
  for (const issue of invoiceStockIssues ?? []) {
    if (issue?.stockForm !== 'Carded') {
      continue
    }
    const row = map.get(canonicalizeFibreStockCode(issue.stockCode))
    if (!row) {
      continue
    }
    row.totalKg -= Number(issue.quantityKg) || 0
  }
  return [...map.values()]
    .map((row) => ({ ...row, totalKg: Number(row.totalKg.toFixed(1)) }))
    .filter((row) => row.totalKg > 0)
}

export function describeCardedSaleShortfall(shifts = [], invoiceStockIssues = [], stockCreations = []) {
  const produced = Object.fromEntries(
    collectCardedStockRows(shifts, [], stockCreations).map((row) => [row.stockCode, row.totalKg]),
  )
  const sold = {}
  for (const issue of invoiceStockIssues ?? []) {
    if (issue?.stockForm !== 'Carded') {
      continue
    }
    const code = canonicalizeFibreStockCode(issue.stockCode)
    if (!code) {
      continue
    }
    sold[code] = (sold[code] ?? 0) + (Number(issue.quantityKg) || 0)
  }
  for (const [code, soldKg] of Object.entries(sold)) {
    if ((produced[code] ?? 0) + 0.05 < soldKg) {
      return `Not enough ${code} left. This change would drop the recorded bales below the ${Number(soldKg.toFixed(1))} kg already sold.`
    }
  }
  return ''
}

export function summarizeCardedDashboard(rows) {
  const totals = new Map()
  for (const row of rows ?? []) {
    const grade = cardedGradeFromStockCode(row.stockCode)
    if (!grade) {
      continue
    }
    totals.set(grade, (totals.get(grade) ?? 0) + (Number(row.totalKg) || 0))
  }
  return [...totals.entries()]
    .map(([grade, kg]) => ({ key: grade, label: grade, totalKg: Number(kg.toFixed(1)) }))
    .filter((item) => item.totalKg > 0)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
}

/** Reactor input still awaiting dried output. Cleared by the full inputKg once weighed. */
export function purificationRunNeedsDriedOutput(run) {
  return Boolean(run) && !(Number(run.outputKg) > 0)
}

export function summarizeFibreSentForDrying(purificationRuns = []) {
  const totalKg = (purificationRuns ?? []).reduce((sum, run) => {
    if (!purificationRunNeedsDriedOutput(run)) {
      return sum
    }
    return sum + (Number(run.inputKg) || 0)
  }, 0)
  return Number(totalKg.toFixed(1))
}

export function nextPurificationRunNumber(runs, date, shiftNumber) {
  const shift = Number(shiftNumber)
  let max = 0
  for (const run of runs ?? []) {
    if (run.date === date && Number(run.shiftNumber) === shift) {
      max = Math.max(max, Number(run.runNumber) || 0)
    }
  }
  return max + 1
}

export function findPurificationRunConflict(runs, { date, shiftNumber, runNumber }, excludeId = '') {
  return (runs ?? []).find(
    (run) =>
      run.id !== excludeId &&
      run.date === date &&
      Number(run.shiftNumber) === Number(shiftNumber) &&
      Number(run.runNumber) === Number(runNumber),
  )
}

export function findCardingShiftConflict(shifts, { date, shiftNumber }, excludeId = '') {
  return (shifts ?? []).find(
    (shift) =>
      shift.id !== excludeId &&
      shift.date === date &&
      Number(shift.shiftNumber) === Number(shiftNumber),
  )
}

function readOptionalKg(value) {
  if (value === '' || value === null || value === undefined) {
    return 0
  }
  return Number(value)
}

export function normalizePurificationProduction(input) {
  const inputKg = readOptionalKg(input?.inputKg)
  const outputKg = readOptionalKg(input?.outputKg)
  const waterLitres = readOptionalKg(input?.waterLitres)
  const sourceStockCode = String(input?.sourceStockCode ?? '').trim()
  if ([inputKg, outputKg, waterLitres].some((value) => !Number.isFinite(value) || value < 0)) {
    return { error: 'Fibre masses and water must be zero or positive numbers.' }
  }
  if (!(inputKg > 0)) {
    return { error: 'Enter the pre-purification fibre mass that went into the reactor.' }
  }
  const legacyUbr = Boolean(input?.allowLegacyUbr) && isUbrLooseStockCode(sourceStockCode)
  if (!isPpurLooseStockCode(sourceStockCode) && !legacyUbr) {
    return { error: 'Select the pre-purification (PPUR) stock the fibre was taken from.' }
  }
  const roundedInput = roundKg(inputKg)
  const roundedOutput = roundKg(outputKg)
  return {
    error: '',
    value: {
      sourceStockCode: canonicalizeFibreStockCode(sourceStockCode),
      batchNumber: batchFromTraceableStockCode(sourceStockCode),
      machine: machineFromTraceableStockCode(sourceStockCode),
      inputKg: roundedInput,
      outputKg: roundedOutput,
      outputStockCode: purificationOutputStockCode(sourceStockCode),
      waterLitres: roundKg(waterLitres),
      efficiency: roundedOutput > 0 ? efficiencyRatio(roundedInput, roundedOutput) : null,
    },
  }
}

export function normalizeCardingShiftIdentity(input) {
  const shiftNumber = parseShiftNumber(input?.shiftNumber)
  const sourceStockCode = canonicalizeFibreStockCode(String(input?.sourceStockCode ?? '').trim())
  const fibreLength = lengthFromCutStockCode(sourceStockCode)
  if (!input?.date) {
    return { error: 'Choose the shift date.' }
  }
  if (shiftNumber == null) {
    return { error: 'Shift number must be 1, 2, or 3.' }
  }
  if (!isCutLooseStockCode(sourceStockCode) || fibreLength == null) {
    return { error: 'Select the cut fibre stock for this shift. The fibre length comes from that stock.' }
  }
  return {
    error: '',
    value: {
      date: input.date,
      shiftNumber,
      fibreLength,
      sourceStockCode,
    },
  }
}

export function normalizeCuttingRecord(input) {
  const quantityKg = readOptionalKg(input?.quantityKg)
  const sourceStockCode = String(input?.sourceStockCode ?? '').trim()
  const fibreLength = parseFibreLength(input?.fibreLength)
  if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
    return { error: 'Enter the kilograms of purified fibre to cut.' }
  }
  if (!isPurLooseStockCode(sourceStockCode)) {
    return { error: 'Select the purified (PUR) stock to cut.' }
  }
  if (fibreLength == null) {
    return { error: 'Enter the fibre length as a whole number, for example 40. It becomes the XX in CUTXX.' }
  }
  const batchNumber = batchFromTraceableStockCode(sourceStockCode)
  return {
    error: '',
    value: {
      sourceStockCode: canonicalizeFibreStockCode(sourceStockCode),
      batchNumber,
      fibreLength,
      quantityKg: roundKg(quantityKg),
      outputStockCode: cutStockCode(batchNumber, fibreLength),
    },
  }
}

export function cuttingStockDeltas(record, direction) {
  if (!record) {
    return []
  }
  const sign = direction
  const quantityKg = Number(record.quantityKg) || 0
  if (!(quantityKg > 0)) {
    return []
  }
  const outputCode =
    canonicalizeFibreStockCode(record.outputStockCode) ||
    cutStockCode(record.batchNumber, record.fibreLength)
  const deltas = []
  if (record.sourceStockCode) {
    deltas.push({
      code: canonicalizeFibreStockCode(record.sourceStockCode),
      delta: -sign * quantityKg,
    })
  }
  if (outputCode) {
    deltas.push({ code: outputCode, delta: sign * quantityKg })
  }
  return deltas
}

export function normalizeCardingLine(input, fibreLength) {
  const sourceStockCode = String(input?.sourceStockCode ?? '').trim()
  if (input?.towKg === '' || input?.towKg == null) {
    return {
      error:
        'Enter the discarded TOW fibre mass after emptying the bags (use 0 if the bags were empty).',
    }
  }
  const towKg = readOptionalKg(input?.towKg)
  if (!Number.isFinite(towKg) || towKg < 0) {
    return { error: 'TOW fibre mass must be zero or a positive number.' }
  }
  const length = parseFibreLength(fibreLength)
  if (length == null) {
    return { error: 'Select the cut fibre stock on the shift before recording output.' }
  }
  if (!isCutLooseStockCode(sourceStockCode) || lengthFromCutStockCode(sourceStockCode) !== length) {
    return {
      error: `Select ${cutGrade(length)} stock. Carding uses cut fibre of the same length, so ${cutGrade(length)} becomes ${cardedGrade(length)}.`,
    }
  }
  const batchNumber = batchFromTraceableStockCode(sourceStockCode)
  const parsedBales = normalizeCardingBaleWeights(input?.baleWeights, batchNumber, length)
  if (parsedBales.error) {
    return { error: parsedBales.error }
  }
  const roundedTow = roundKg(towKg)
  return {
    error: '',
    value: {
      sourceStockCode: canonicalizeFibreStockCode(sourceStockCode),
      batchNumber,
      machine: machineFromTraceableStockCode(sourceStockCode),
      towKg: roundedTow,
      inputKg: 0,
      outputKg: parsedBales.outputKg,
      outputStockCode: cardedStockRoot(batchNumber, length),
      bales: parsedBales.bales,
      efficiency: null,
    },
  }
}

export function balancesByStockCode(options) {
  const balances = {}
  for (const option of options ?? []) {
    if (!option?.stockCode) {
      continue
    }
    balances[option.stockCode] = Number(option.totalKg) || 0
  }
  return balances
}

export function describeStockShortfall(balances, deltas) {
  const deltaByCode = {}
  for (const delta of deltas ?? []) {
    if (!delta?.code) {
      continue
    }
    deltaByCode[delta.code] = (deltaByCode[delta.code] ?? 0) + Number(delta.delta || 0)
  }
  for (const [code, delta] of Object.entries(deltaByCode)) {
    if (!delta) {
      continue
    }
    const next = Number((((balances?.[code] ?? 0) + delta)).toFixed(1))
    if (next < 0) {
      return `Not enough ${code} available. This entry would leave ${next} kg.`
    }
  }
  return ''
}

export function purificationStockDeltas(run, direction) {
  if (!run) {
    return []
  }
  const sign = direction
  const deltas = []
  const inputKg = Number(run.inputKg) || 0
  const outputKg = Number(run.outputKg) || 0
  if (run.sourceStockCode && inputKg > 0) {
    deltas.push({ code: canonicalizeFibreStockCode(run.sourceStockCode), delta: -sign * inputKg })
  }
  const outputCode =
    canonicalizeFibreStockCode(run.outputStockCode) || purificationOutputStockCode(run.sourceStockCode)
  if (outputCode && outputKg > 0) {
    deltas.push({ code: outputCode, delta: sign * outputKg })
  }
  return deltas
}

export function cardingLineStockDeltas(line, fibreLength, direction) {
  if (!line) {
    return []
  }
  const sign = direction
  const deltas = []
  const issuedKg = cardingCutIssuedKg(line)
  const outputKg = Number(line.outputKg) || 0
  const towKg = usesCardingTowRecording(line) ? Number(line.towKg) || 0 : 0
  if (line.sourceStockCode && issuedKg > 0) {
    deltas.push({ code: canonicalizeFibreStockCode(line.sourceStockCode), delta: -sign * issuedKg })
  }
  const towCode = cardingTowStockCode(line.batchNumber)
  if (towCode && towKg > 0) {
    deltas.push({ code: towCode, delta: sign * roundKg(towKg) })
  }
  if (!lineHasCardedBales(line)) {
    const outputCode =
      canonicalizeFibreStockCode(line.outputStockCode) ||
      cardedOutputStockCode(line.sourceStockCode, fibreLength)
    if (outputCode && outputKg > 0) {
      deltas.push({ code: outputCode, delta: sign * outputKg })
    }
  }
  return deltas
}

export function finishingRecordsForStockView({
  purificationRuns = [],
  cardingShifts = [],
  showAbsoluteStock = false,
  selectedBatchFilter = 'all',
  dateFrom = '',
  dateTo = '',
} = {}) {
  const inView = (date, batchNumber) => {
    if (showAbsoluteStock) {
      return true
    }
    if (selectedBatchFilter === 'all') {
      return date >= dateFrom && date <= dateTo
    }
    return normalizeBatchNumber(batchNumber) === selectedBatchFilter
  }
  return {
    purificationRuns: (purificationRuns ?? []).filter((run) => inView(run.date, run.batchNumber)),
    cardingShifts: (cardingShifts ?? [])
      .map((shift) => ({
        ...shift,
        lines: (shift.lines ?? []).filter((line) => inView(shift.date, line.batchNumber)),
      }))
      .filter((shift) => shift.lines.length > 0),
  }
}

export function applyPurificationReceipts(stockMap, receipts = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  const touch = (code, batchNumber, deltaKg) => {
    if (!code || !deltaKg) {
      return
    }
    if (!stockMap[code]) {
      stockMap[code] = {
        stockCode: code,
        batchNumber: normalizeBatchNumber(batchNumber),
        totalKg: 0,
        movements: 0,
      }
    }
    stockMap[code].totalKg += deltaKg
    if (countMovements) {
      stockMap[code].movements = Number(stockMap[code].movements ?? 0) + 1
    }
  }
  for (const receipt of receipts ?? []) {
    const kg = Number(receipt.quantityKg) || 0
    if (kg <= 0) {
      continue
    }
    if (receipt.sourceStockForm !== 'Baled' && receipt.sourceStockCode) {
      touch(canonicalizeFibreStockCode(receipt.sourceStockCode), receipt.batchNumber, -kg)
    }
    const outputCode =
      canonicalizeFibreStockCode(receipt.outputStockCode) || ppurStockCode(receipt.batchNumber)
    touch(outputCode, receipt.batchNumber, kg)
  }
}

export function appendPurificationReceiptMovements(movements, receipts = []) {
  for (const receipt of receipts ?? []) {
    const kg = Number(receipt.quantityKg) || 0
    if (kg <= 0) {
      continue
    }
    const outputCode =
      canonicalizeFibreStockCode(receipt.outputStockCode) || ppurStockCode(receipt.batchNumber)
    const brokenCount = Array.isArray(receipt.brokenBaleIds) ? receipt.brokenBaleIds.length : 0
    if (receipt.sourceStockCode) {
      movements.push({
        id: `PREC-OUT-${receipt.id}`,
        date: receipt.date,
        stockCode: canonicalizeFibreStockCode(receipt.sourceStockCode),
        stockForm: receipt.sourceStockForm === 'Baled' ? 'Baled' : 'Loose',
        direction: 'out',
        quantityKg: kg,
        source: 'Purification',
        detail:
          receipt.sourceStockForm === 'Baled'
            ? `Bales broken for purification${brokenCount ? ` (${brokenCount})` : ''}`
            : 'Loose fibre received for purification',
        reference: '',
      })
    }
    movements.push({
      id: `PREC-IN-${receipt.id}`,
      date: receipt.date,
      stockCode: outputCode,
      stockForm: 'Loose',
      direction: 'in',
      quantityKg: kg,
      source: 'Purification',
      detail: 'Pre-purification fibre',
      reference: '',
    })
  }
  return movements
}

export function applyCuttingStock(stockMap, cuttingRecords = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  const touch = (code, batchNumber, deltaKg) => {
    if (!code || !deltaKg) {
      return
    }
    if (!stockMap[code]) {
      stockMap[code] = {
        stockCode: code,
        batchNumber: normalizeBatchNumber(batchNumber),
        totalKg: 0,
        movements: 0,
      }
    }
    stockMap[code].totalKg += deltaKg
    if (countMovements) {
      stockMap[code].movements = Number(stockMap[code].movements ?? 0) + 1
    }
  }
  for (const record of cuttingRecords ?? []) {
    const kg = Number(record.quantityKg) || 0
    if (kg <= 0) {
      continue
    }
    if (record.sourceStockCode) {
      touch(canonicalizeFibreStockCode(record.sourceStockCode), record.batchNumber, -kg)
    }
    const outputCode =
      canonicalizeFibreStockCode(record.outputStockCode) ||
      cutStockCode(record.batchNumber, record.fibreLength)
    touch(outputCode, record.batchNumber, kg)
  }
}

export function appendCuttingMovements(movements, cuttingRecords = []) {
  for (const record of cuttingRecords ?? []) {
    const kg = Number(record.quantityKg) || 0
    if (kg <= 0) {
      continue
    }
    const outputCode =
      canonicalizeFibreStockCode(record.outputStockCode) ||
      cutStockCode(record.batchNumber, record.fibreLength)
    if (record.sourceStockCode) {
      movements.push({
        id: `CUT-OUT-${record.id}`,
        date: record.date,
        stockCode: canonicalizeFibreStockCode(record.sourceStockCode),
        stockForm: 'Loose',
        direction: 'out',
        quantityKg: kg,
        source: 'Cutting',
        detail: `Cut to ${cutGrade(record.fibreLength) || outputCode.split('-').slice(-1)[0]}`,
        reference: '',
      })
    }
    if (outputCode) {
      movements.push({
        id: `CUT-IN-${record.id}`,
        date: record.date,
        stockCode: outputCode,
        stockForm: 'Loose',
        direction: 'in',
        quantityKg: kg,
        source: 'Cutting',
        detail: `Cut fibre ${cutGrade(record.fibreLength) || outputCode.split('-').slice(-1)[0]}`,
        reference: '',
      })
    }
  }
  return movements
}

export function summarizeCutDashboard(rows) {
  const totals = new Map()
  for (const row of rows ?? []) {
    const grade = cutGradeFromStockCode(row.stockCode)
    if (!grade || row?.stockForm === 'Carded') {
      continue
    }
    totals.set(grade, (totals.get(grade) ?? 0) + (Number(row.totalKg) || 0))
  }
  return [...totals.entries()]
    .map(([grade, kg]) => ({ key: grade, label: grade, totalKg: Number(kg.toFixed(1)) }))
    .filter((item) => item.totalKg > 0)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
}

export function applyFinishingStock(stockMap, purificationRuns = [], cardingShifts = [], options = {}) {
  const countMovements = Boolean(options.countMovements)
  const touch = (code, batchNumber, deltaKg) => {
    if (!code || !deltaKg) {
      return
    }
    if (!stockMap[code]) {
      stockMap[code] = {
        stockCode: code,
        batchNumber: normalizeBatchNumber(batchNumber),
        totalKg: 0,
        movements: 0,
      }
    }
    stockMap[code].totalKg += deltaKg
    if (countMovements) {
      stockMap[code].movements = Number(stockMap[code].movements ?? 0) + 1
    }
  }

  for (const run of purificationRuns ?? []) {
    const inputKg = Number(run.inputKg) || 0
    const outputKg = Number(run.outputKg) || 0
    if (inputKg > 0 && run.sourceStockCode) {
      touch(canonicalizeFibreStockCode(run.sourceStockCode), run.batchNumber, -inputKg)
    }
    const outputCode =
      canonicalizeFibreStockCode(run.outputStockCode) || purificationOutputStockCode(run.sourceStockCode)
    if (outputKg > 0 && outputCode) {
      touch(outputCode, run.batchNumber, outputKg)
    }
  }

  for (const shift of cardingShifts ?? []) {
    for (const line of shift.lines ?? []) {
      const issuedKg = cardingCutIssuedKg(line)
      const outputKg = Number(line.outputKg) || 0
      const towKg = usesCardingTowRecording(line) ? Number(line.towKg) || 0 : 0
      if (issuedKg > 0 && line.sourceStockCode) {
        touch(canonicalizeFibreStockCode(line.sourceStockCode), line.batchNumber, -issuedKg)
      }
      const towCode = cardingTowStockCode(line.batchNumber)
      if (towCode && towKg > 0) {
        touch(towCode, line.batchNumber, towKg)
      }
      if (!lineHasCardedBales(line)) {
        const outputCode =
          canonicalizeFibreStockCode(line.outputStockCode) ||
          cardedOutputStockCode(line.sourceStockCode, shift.fibreLength)
        if (outputKg > 0 && outputCode) {
          touch(outputCode, line.batchNumber, outputKg)
        }
      }
    }
  }
}

export function appendFinishingMovements(movements, purificationRuns = [], cardingShifts = []) {
  for (const run of purificationRuns ?? []) {
    const inputKg = Number(run.inputKg) || 0
    const outputKg = Number(run.outputKg) || 0
    if (run.sourceStockCode && inputKg > 0) {
      movements.push({
        id: `PRUN-OUT-${run.id}`,
        date: run.date,
        stockCode: canonicalizeFibreStockCode(run.sourceStockCode),
        stockForm: 'Loose',
        direction: 'out',
        quantityKg: inputKg,
        source: 'Purification',
        detail: `Issued to reactor · shift ${run.shiftNumber} run ${run.runNumber}`,
        reference: '',
      })
    }
    const outputCode =
      canonicalizeFibreStockCode(run.outputStockCode) || purificationOutputStockCode(run.sourceStockCode)
    if (outputCode && outputKg > 0) {
      movements.push({
        id: `PRUN-IN-${run.id}`,
        date: run.date,
        stockCode: outputCode,
        stockForm: 'Loose',
        direction: 'in',
        quantityKg: outputKg,
        source: 'Purification',
        detail: `Purified fibre · shift ${run.shiftNumber} run ${run.runNumber}`,
        reference: '',
      })
    }
  }

  for (const shift of cardingShifts ?? []) {
    for (const line of shift.lines ?? []) {
      const issuedKg = cardingCutIssuedKg(line)
      const outputKg = Number(line.outputKg) || 0
      const towKg = usesCardingTowRecording(line) ? Number(line.towKg) || 0 : 0
      if (line.sourceStockCode && issuedKg > 0) {
        movements.push({
          id: `CSH-OUT-${line.id}`,
          date: shift.date,
          stockCode: canonicalizeFibreStockCode(line.sourceStockCode),
          stockForm: 'Loose',
          direction: 'out',
          quantityKg: issuedKg,
          source: 'Carding',
          detail: usesCardingTowRecording(line)
            ? `Issued to carding (out + TOW) · shift ${shift.shiftNumber}`
            : `Issued to carding · shift ${shift.shiftNumber}`,
          reference: '',
        })
      }
      const towCode = cardingTowStockCode(line.batchNumber)
      if (towCode && towKg > 0) {
        movements.push({
          id: `CSH-TOW-${line.id}`,
          date: shift.date,
          stockCode: towCode,
          stockForm: 'Loose',
          direction: 'in',
          quantityKg: roundKg(towKg),
          source: 'Carding',
          detail: `Discarded TOW · shift ${shift.shiftNumber}`,
          reference: '',
        })
      }
      if (lineHasCardedBales(line)) {
        const root = cardedStockRoot(line.batchNumber, shift.fibreLength) || line.outputStockCode
        movements.push({
          id: `CSH-IN-${line.id}`,
          date: shift.date,
          stockCode: root,
          stockForm: 'Carded',
          direction: 'in',
          quantityKg: roundKg(line.bales.reduce((sum, bale) => sum + (Number(bale.weightKg) || 0), 0)),
          source: 'Carding',
          detail: `${line.bales.length} bale${line.bales.length === 1 ? '' : 's'}: ${line.bales
            .map((bale) => bale.baleCode)
            .join(', ')}`,
          reference: '',
        })
      } else {
        const outputCode =
          canonicalizeFibreStockCode(line.outputStockCode) ||
          cardedOutputStockCode(line.sourceStockCode, shift.fibreLength)
        if (outputCode && outputKg > 0) {
          movements.push({
            id: `CSH-IN-${line.id}`,
            date: shift.date,
            stockCode: outputCode,
            stockForm: 'Loose',
            direction: 'in',
            quantityKg: outputKg,
            source: 'Carding',
            detail: `Carded fibre ${cardedGrade(shift.fibreLength) || outputCode.split('-').slice(-1)[0]} · shift ${shift.shiftNumber}`,
            reference: '',
          })
        }
      }
    }
  }
  return movements
}
