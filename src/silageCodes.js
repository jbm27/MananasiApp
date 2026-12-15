function normalizeBatchNumber(batchNumber) {
  const [yearPart, fieldPart] = String(batchNumber ?? '').split('-')
  const year = Number(yearPart)
  const field = Number(fieldPart)
  if (Number.isNaN(year) || Number.isNaN(field)) {
    return String(batchNumber ?? '')
  }
  return `${year}-${String(field).padStart(3, '0')}`
}

export const SILAGE_DRY_MATTER_OPTIONS = [25, 35]

export function normalizeSilageDryMatterPercent(value) {
  const numeric = Number(value)
  if (numeric === 25) {
    return 25
  }
  return 35
}

export function getSilageProductCodeSuffix(dryMatterPercent) {
  return `SLG${normalizeSilageDryMatterPercent(dryMatterPercent)}`
}

export function findSilageGradeInBagCode(bagCode) {
  const parts = String(bagCode ?? '').split('-')
  for (const grade of ['SLG25', 'SLG35', 'SLG']) {
    const index = parts.indexOf(grade)
    if (index >= 0) {
      return { grade, index, parts }
    }
  }
  return null
}

export function getSilageDryMatterFromBagCode(bagCode) {
  const match = findSilageGradeInBagCode(bagCode)
  if (!match) {
    return 35
  }
  if (match.grade === 'SLG25') {
    return 25
  }
  return 35
}

/** Stock series code, e.g. 2026-000-SLG35-050 */
export function buildSilageSeriesCode(batchNumber, massKg, dryMatterPercent = 35) {
  const normalizedBatch = normalizeBatchNumber(batchNumber)
  const massPart = String(Math.round(Number(massKg))).padStart(3, '0')
  return `${normalizedBatch}-${getSilageProductCodeSuffix(dryMatterPercent)}-${massPart}`
}

/** Individual bag label code, e.g. 2026-000-SLG35-050-0001 */
export function buildSilageBagCode(batchNumber, massKg, bagNumber, dryMatterPercent = 35) {
  const serialPart = String(bagNumber).padStart(4, '0')
  return `${buildSilageSeriesCode(batchNumber, massKg, dryMatterPercent)}-${serialPart}`
}

export function parseSilageBagCode(bagCode, record = {}) {
  const match = findSilageGradeInBagCode(bagCode)
  if (!match) {
    return null
  }
  const { grade, index, parts } = match
  const batch = normalizeBatchNumber(`${parts[0]}-${parts[1]}`)
  const normalizedGrade = grade === 'SLG' ? 'SLG35' : grade
  const dm = normalizedGrade === 'SLG25' ? 25 : 35
  const massIndex = index + 1
  const massRaw = parts[massIndex] ?? String(Math.round(record.massKg ?? 50))
  const massKg = Number(massRaw)
  const serialPart = parts[massIndex + 1]
  let serial = serialPart !== undefined ? Number(serialPart) : 0
  if ((!serial || Number.isNaN(serial)) && serialPart === undefined) {
    serial = extractSilageSerialFromRecordId(record.id)
  }
  return {
    batch,
    grade: normalizedGrade,
    dm,
    massKg: Number.isNaN(massKg) ? Math.round(record.massKg ?? 50) : massKg,
    serial: Number.isNaN(serial) ? 0 : serial,
  }
}

function extractSilageSerialFromRecordId(recordId) {
  const id = String(recordId ?? '')
  const openingMatch = id.match(/SLG-(\d+)$/i)
  if (openingMatch) {
    return Number(openingMatch[1])
  }
  const createMatch = id.match(/-(\d+)$/)
  if (createMatch && id.startsWith('SLG-')) {
    return Number(createMatch[1])
  }
  return 0
}

export function migrateLegacySilageBagCode(bagCode, record = {}) {
  const parsed = parseSilageBagCode(bagCode, record)
  if (!parsed) {
    if (record?.batchNumber && record?.massKg) {
      const serial = extractSilageSerialFromRecordId(record.id) || 1
      return buildSilageBagCode(
        record.batchNumber,
        record.massKg,
        serial,
        record.dryMatterPercent ?? 35,
      )
    }
    return String(bagCode ?? '')
  }
  const serial = parsed.serial || extractSilageSerialFromRecordId(record.id)
  if (!serial) {
    return buildSilageSeriesCode(parsed.batch, parsed.massKg, parsed.dm)
  }
  return buildSilageBagCode(parsed.batch, parsed.massKg, serial, parsed.dm)
}

export function getSilageBagSerialFromCode(bagCode, record = {}) {
  const migrated = migrateLegacySilageBagCode(bagCode, record)
  const parsed = parseSilageBagCode(migrated, record)
  return parsed?.serial ?? 0
}

export function getSilageRecordSerial(record) {
  return getSilageBagSerialFromCode(record?.bagCode ?? '', record)
}

/** Missing bag numbers are treated as bag 1 so a lone unnumbered bag can be labelled or deleted. */
export function effectiveSilageSerial(record) {
  const serial = Number(getSilageRecordSerial(record))
  if (!Number.isFinite(serial) || serial <= 0) {
    return 1
  }
  return serial
}

export function getSilageBagSeriesCode(record) {
  const bagCode = migrateLegacySilageBagCode(record.bagCode ?? '', record)
  const parsed = parseSilageBagCode(bagCode, record)
  if (parsed) {
    return buildSilageSeriesCode(parsed.batch, parsed.massKg, parsed.dm)
  }
  return buildSilageSeriesCode(
    record.batchNumber,
    record.massKg,
    normalizeSilageDryMatterPercent(record.dryMatterPercent ?? 35),
  )
}

export function migrateSilageRecord(record) {
  if (!record || typeof record !== 'object') {
    return record
  }
  const bagCode = migrateLegacySilageBagCode(record.bagCode, record)
  const parsed = parseSilageBagCode(bagCode, record)
  return {
    ...record,
    bagCode,
    dryMatterPercent: parsed?.dm ?? record.dryMatterPercent ?? 35,
  }
}

function bagIdentity(record) {
  const parsed = parseSilageBagCode(record.bagCode, record)
  const series = getSilageBagSeriesCode(record)
  return {
    parsed,
    series,
    serial: getSilageRecordSerial(record),
    batch: parsed?.batch ?? record.batchNumber,
    massKg: parsed?.massKg ?? record.massKg,
    dm: parsed?.dm ?? record.dryMatterPercent ?? 35,
  }
}

/**
 * Give every silage bag a unique serial inside its series.
 * Unnumbered bags (series code only, serial 0) become 0001, 0002, …
 */
export function migrateSilageRecords(records) {
  if (!Array.isArray(records)) {
    return records
  }
  const prepared = records.map((record, index) => ({
    record: migrateSilageRecord(record),
    index,
  }))
  const usedCodes = new Set()
  const maxSerial = new Map()
  const byIndex = new Map()

  for (const entry of prepared) {
    const identity = bagIdentity(entry.record)
    if (!identity.series || identity.serial <= 0) {
      continue
    }
    const bagCode = buildSilageBagCode(identity.batch, identity.massKg, identity.serial, identity.dm)
    usedCodes.add(bagCode)
    maxSerial.set(identity.series, Math.max(maxSerial.get(identity.series) ?? 0, identity.serial))
    const id = entry.record.id || `SLG-${identity.series}-${String(identity.serial).padStart(4, '0')}`
    byIndex.set(entry.index, { ...entry.record, id, bagCode })
  }

  const missing = prepared
    .filter((entry) => !byIndex.has(entry.index))
    .sort((left, right) => {
      const idCompare = String(left.record.id ?? '').localeCompare(String(right.record.id ?? ''))
      return idCompare !== 0 ? idCompare : left.index - right.index
    })

  for (const entry of missing) {
    const identity = bagIdentity(entry.record)
    if (!identity.series) {
      byIndex.set(entry.index, entry.record)
      continue
    }
    let serial = (maxSerial.get(identity.series) ?? 0) + 1
    let bagCode = buildSilageBagCode(identity.batch, identity.massKg, serial, identity.dm)
    while (usedCodes.has(bagCode)) {
      serial += 1
      bagCode = buildSilageBagCode(identity.batch, identity.massKg, serial, identity.dm)
    }
    usedCodes.add(bagCode)
    maxSerial.set(identity.series, serial)
    const id = entry.record.id || `SLG-${identity.series}-${String(serial).padStart(4, '0')}`
    byIndex.set(entry.index, { ...entry.record, id, bagCode })
  }

  return prepared.map((entry) => byIndex.get(entry.index) ?? entry.record)
}
