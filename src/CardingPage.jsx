import { useState } from 'react'
import { usePageSection } from './pageSection.js'
import { compareEmployeesByName } from './employeeFields.js'
import CollapsibleSection from './CollapsibleSection.jsx'
import {
  SHIFT_NUMBERS,
  batchFromTraceableStockCode,
  cardedBaleCode,
  cardedGrade,
  cardedStockRoot,
  cardingCutIssuedKg,
  cardingProductionRate,
  cutGrade,
  cutStockCode,
  formatCardingProductionRate,
  formatCardingRuntimeHours,
  formatDisplayDate,
  formatFibreLengthMm,
  formatProductionRate,
  isCutLooseStockCode,
  isPurLooseStockCode,
  lengthFromCutStockCode,
  normalizeBatchNumber,
  parseFibreLength,
  usesCardingTowRecording,
} from './fibreFinishing.js'

function staffingWarnings(attendantCount) {
  const warnings = []
  if (attendantCount === 0) {
    warnings.push('No carding attendants selected.')
  }
  return warnings
}

function stockOptionsForEntry(looseStockOptions, selectedBatchFilter, currentCode, reserved, matches) {
  const matching = (looseStockOptions ?? []).filter((item) => matches(item.stockCode))
  const filtered =
    selectedBatchFilter === 'all'
      ? [...matching]
      : matching.filter((item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter)
  for (const code of [currentCode, reserved?.code].filter(Boolean)) {
    if (!matches(code) || filtered.some((item) => item.stockCode === code)) {
      continue
    }
    const existing = matching.find((item) => item.stockCode === code)
    filtered.push(
      existing ?? {
        stockCode: code,
        batchNumber: batchFromTraceableStockCode(code),
        totalKg: 0,
      },
    )
  }
  return filtered
    .map((option) =>
      reserved?.code === option.stockCode && reserved.kg > 0
        ? {
            ...option,
            totalKg: Number((Number(option.totalKg) + Number(reserved.kg)).toFixed(1)),
          }
        : option,
    )
    .sort((a, b) => a.stockCode.localeCompare(b.stockCode))
}

export default function CardingPage({
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  cardingShifts,
  cuttingRecords = [],
  looseStockOptions,
  onSaveCuttingRecord,
  onDeleteCuttingRecord,
  onSaveCardingShift,
  onDeleteCardingShift,
  onSaveCardingLine,
  onDeleteCardingLine,
  onPrintCardingLabels,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
  canClockStaff = false,
  onClockEmployee,
}) {
  const { openSection } = usePageSection()
  const canManage = currentUserDataEntryPermissions.has('carding-entry')
  const [showCutting, setShowCutting] = useState(false)
  const [showShiftEntry, setShowShiftEntry] = useState(false)
  const [showLineEntry, setShowLineEntry] = useState(false)
  const [showRegister, setShowRegister] = useState(false)
  const [showAttendance, setShowAttendance] = useState(false)
  const [editingShiftId, setEditingShiftId] = useState('')
  const [shiftDate, setShiftDate] = useState(dateTo)
  const [shiftNumber, setShiftNumber] = useState('1')
  const [shiftSourceStockCode, setShiftSourceStockCode] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [attendantIds, setAttendantIds] = useState([])
  const [lineShiftId, setLineShiftId] = useState('')
  const [editingLineId, setEditingLineId] = useState('')
  const [sourceStockCode, setSourceStockCode] = useState('')
  const [towKg, setTowKg] = useState('')
  const [runtimeHours, setRuntimeHours] = useState('')
  const [runtimeShiftId, setRuntimeShiftId] = useState('')
  const [baleWeights, setBaleWeights] = useState([''])
  const [printableBales, setPrintableBales] = useState([])
  const [status, setStatus] = useState('')
  const [attendanceViewingEmployeeId, setAttendanceViewingEmployeeId] = useState('')
  const [showTeamClock, setShowTeamClock] = useState(false)
  const [clockingEmployeeId, setClockingEmployeeId] = useState('')
  const [clockStatus, setClockStatus] = useState('')
  const [cutSourceStockCode, setCutSourceStockCode] = useState('')
  const [cutQuantityKg, setCutQuantityKg] = useState('')
  const [cutLength, setCutLength] = useState('')
  const [cuttingStatus, setCuttingStatus] = useState('')

  const clockedInSupervisors = employees
    .filter(
      (employee) => employee.role === 'carding-supervisor' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)
  const clockedInAttendants = employees
    .filter(
      (employee) => employee.role === 'carding-attendant' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)
  const allSupervisors = employees
    .filter((employee) => employee.role === 'carding-supervisor' || employee.id === supervisorId)
    .sort(compareEmployeesByName)
  const allAttendants = employees
    .filter(
      (employee) => employee.role === 'carding-attendant' || attendantIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)

  const shiftNeedsOutput = (shift) =>
    !(shift.lines ?? []).some((line) => Number(line.outputKg) > 0)
  const shiftInDateView = (shift) => shift.date >= dateFrom && shift.date <= dateTo
  const shiftMatchesBatch = (shift) => {
    if (
      (shift.lines ?? []).some(
        (line) => normalizeBatchNumber(line.batchNumber) === selectedBatchFilter,
      )
    ) {
      return true
    }
    return (
      normalizeBatchNumber(batchFromTraceableStockCode(shift.sourceStockCode)) ===
      selectedBatchFilter
    )
  }
  const sortShifts = (shifts) =>
    shifts.slice().sort((a, b) =>
      a.date === b.date
        ? Number(b.shiftNumber) - Number(a.shiftNumber)
        : b.date.localeCompare(a.date),
    )
  const filteredShifts = sortShifts(
    selectedBatchFilter === 'all'
      ? cardingShifts.filter(shiftInDateView)
      : cardingShifts.filter(shiftMatchesBatch),
  )
  const waitingShifts = sortShifts(
    selectedBatchFilter === 'all'
      ? cardingShifts.filter((shift) => shiftNeedsOutput(shift) && !shiftInDateView(shift))
      : cardingShifts.filter(
          (shift) => shiftNeedsOutput(shift) && shiftMatchesBatch(shift) && !shiftInDateView(shift),
        ),
  )

  const visibleLines = filteredShifts.flatMap((shift) =>
    (shift.lines ?? [])
      .filter((line) =>
        selectedBatchFilter === 'all'
          ? true
          : normalizeBatchNumber(line.batchNumber) === selectedBatchFilter,
      )
      .map((line) => ({ ...line, shift })),
  )
  const totalOutputKg = visibleLines.reduce((sum, line) => sum + (Number(line.outputKg) || 0), 0)
  const totalTowKg = visibleLines.reduce(
    (sum, line) => sum + (usesCardingTowRecording(line) ? Number(line.towKg) || 0 : 0),
    0,
  )
  const shiftsWithRuntime = filteredShifts.filter((shift) => Number(shift.runtimeHours) > 0)
  const averageRuntimeHours =
    shiftsWithRuntime.length > 0
      ? shiftsWithRuntime.reduce((sum, shift) => sum + Number(shift.runtimeHours), 0) /
        shiftsWithRuntime.length
      : null
  const shiftOutputKg = (shift) =>
    (selectedBatchFilter === 'all'
      ? shift.lines ?? []
      : (shift.lines ?? []).filter(
          (line) => normalizeBatchNumber(line.batchNumber) === selectedBatchFilter,
        )
    ).reduce((sum, line) => sum + (Number(line.outputKg) || 0), 0)
  const ratedShifts = shiftsWithRuntime.filter((shift) => shiftOutputKg(shift) > 0)
  const averageProductionRate =
    ratedShifts.length > 0
      ? ratedShifts.reduce(
          (sum, shift) => sum + cardingProductionRate(shiftOutputKg(shift), shift.runtimeHours),
          0,
        ) / ratedShifts.length
      : null
  const warnings = staffingWarnings(attendantIds.length)
  const selectedLineShift =
    cardingShifts.find((shift) => shift.id === lineShiftId) ?? filteredShifts[0] ?? cardingShifts[0]
  const activeLineShiftId = lineShiftId || selectedLineShift?.id || ''
  const activeShift = cardingShifts.find((shift) => shift.id === activeLineShiftId) ?? null
  const outputSourceStockCode = activeShift?.sourceStockCode || sourceStockCode
  const previewBatch = outputSourceStockCode ? batchFromTraceableStockCode(outputSourceStockCode) : ''
  const previewRoot =
    activeShift && previewBatch ? cardedStockRoot(previewBatch, activeShift.fibreLength) : ''
  const previewBales = previewRoot
    ? baleWeights
        .map((weight) => cardedBaleCode(previewBatch, activeShift.fibreLength, weight))
        .filter(Boolean)
    : []
  const previewOutputKg = baleWeights.reduce((sum, weight) => {
    const value = Number(weight)
    return Number.isFinite(value) && value > 0 ? sum + value : sum
  }, 0)
  const editingLine = activeShift?.lines?.find((line) => line.id === editingLineId)
  const runtimeValue =
    activeShift && runtimeShiftId === activeShift.id
      ? runtimeHours
      : activeShift?.runtimeHours > 0
        ? String(activeShift.runtimeHours)
        : ''
  const otherShiftOutputKg = (activeShift?.lines ?? [])
    .filter((line) => line.id !== editingLineId)
    .reduce((sum, line) => sum + (Number(line.outputKg) || 0), 0)
  const cutLengthOnShift = activeShift?.fibreLength
  const cutOptions = stockOptionsForEntry(
    looseStockOptions,
    selectedBatchFilter,
    outputSourceStockCode,
    {
      code: editingLine?.sourceStockCode ?? '',
      kg: cardingCutIssuedKg(editingLine),
    },
    (code) => isCutLooseStockCode(code) && lengthFromCutStockCode(code) === parseFibreLength(cutLengthOnShift),
  )
  const purOptions = stockOptionsForEntry(
    looseStockOptions,
    selectedBatchFilter,
    cutSourceStockCode,
    null,
    isPurLooseStockCode,
  )
  const previewCutCode =
    cutSourceStockCode && parseFibreLength(cutLength)
      ? cutStockCode(batchFromTraceableStockCode(cutSourceStockCode), cutLength)
      : ''
  const filteredCuts = (
    selectedBatchFilter === 'all'
      ? cuttingRecords.filter((record) => record.date >= dateFrom && record.date <= dateTo)
      : cuttingRecords.filter(
          (record) => normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
        )
  )
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || a.outputStockCode.localeCompare(b.outputStockCode))
  const supervisorChoices = editingShiftId ? allSupervisors : clockedInSupervisors
  const attendantChoices = editingShiftId ? allAttendants : clockedInAttendants
  const lengthLocked =
    Boolean(editingShiftId) &&
    (cardingShifts.find((shift) => shift.id === editingShiftId)?.lines ?? []).some(
      (line) => Number(line.outputKg) > 0,
    )
  const lockedLength = lengthLocked
    ? cardingShifts.find((shift) => shift.id === editingShiftId)?.fibreLength
    : null
  const shiftCutOptions = stockOptionsForEntry(
    looseStockOptions,
    selectedBatchFilter,
    shiftSourceStockCode,
    null,
    (code) =>
      isCutLooseStockCode(code) &&
      (lockedLength == null || lengthFromCutStockCode(code) === parseFibreLength(lockedLength)),
  )
  const selectedCutLength = lengthFromCutStockCode(shiftSourceStockCode)

  const attendanceRows = Object.values(
    filteredShifts.reduce((map, shift) => {
      if (shift.supervisorId) {
        if (!map[shift.supervisorId]) {
          map[shift.supervisorId] = {
            id: shift.supervisorId,
            name: shift.supervisorName || shift.supervisorId,
            role: 'Carding Supervisor',
            dates: new Set(),
            shifts: 0,
          }
        }
        map[shift.supervisorId].dates.add(shift.date)
        map[shift.supervisorId].shifts += 1
      }
      ;(shift.attendantIds ?? []).forEach((id, index) => {
        if (!map[id]) {
          map[id] = {
            id,
            name: shift.attendantNames?.[index] ?? id,
            role: 'Carding Attendant',
            dates: new Set(),
            shifts: 0,
          }
        }
        map[id].dates.add(shift.date)
        map[id].shifts += 1
      })
      return map
    }, {}),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      daysWorked: item.dates.size,
      shifts: item.shifts,
    }))
    .sort((a, b) => b.daysWorked - a.daysWorked || a.name.localeCompare(b.name))

  function toggleAttendant(employeeId) {
    setAttendantIds((prev) =>
      prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId],
    )
  }

  function resetShiftForm() {
    setEditingShiftId('')
    setShiftDate(dateTo)
    setShiftNumber('1')
    setShiftSourceStockCode('')
    setSupervisorId('')
    setAttendantIds([])
  }

  function resetLineForm() {
    setEditingLineId('')
    setSourceStockCode('')
    setTowKg('')
    setBaleWeights([''])
  }

  function updateBaleWeight(index, value) {
    setBaleWeights((prev) => prev.map((item, itemIndex) => (itemIndex === index ? value : item)))
  }

  function addBaleWeight() {
    setBaleWeights((prev) => [...prev, ''])
  }

  function removeBaleWeight(index) {
    setBaleWeights((prev) => (prev.length === 1 ? [''] : prev.filter((_, itemIndex) => itemIndex !== index)))
  }

  function startEditingShift(shift) {
    setEditingShiftId(shift.id)
    setShiftDate(shift.date)
    setShiftNumber(String(shift.shiftNumber))
    setShiftSourceStockCode(
      shift.sourceStockCode || (shift.lines ?? []).find((line) => line.sourceStockCode)?.sourceStockCode || '',
    )
    setSupervisorId(shift.supervisorId ?? '')
    setAttendantIds([...(shift.attendantIds ?? [])])
    setStatus('')
    setShowShiftEntry(true)
    openSection('start-shift')
  }

  function startEditingLine(shift, line) {
    setLineShiftId(shift.id)
    setEditingLineId(line.id)
    setSourceStockCode(line.sourceStockCode ?? '')
    setTowKg(usesCardingTowRecording(line) ? String(line.towKg ?? 0) : '')
    setRuntimeShiftId(shift.id)
    setRuntimeHours(shift.runtimeHours > 0 ? String(shift.runtimeHours) : '')
    setBaleWeights(
      line.bales?.length
        ? line.bales.map((bale) => String(bale.weightKg))
        : line.outputKg > 0
          ? [String(line.outputKg)]
          : [''],
    )
    setStatus('')
    setShowLineEntry(true)
    openSection('record-output')
  }

  function handleSaveCut(event) {
    event.preventDefault()
    if (!canManage) {
      setCuttingStatus('You do not have permission to record cutting.')
      return
    }
    const result = onSaveCuttingRecord?.({
      sourceStockCode: cutSourceStockCode,
      quantityKg: cutQuantityKg,
      fibreLength: cutLength,
    })
    setCuttingStatus(result?.message ?? '')
    if (!result?.ok) {
      return
    }
    setCutQuantityKg('')
  }

  function handleDeleteCut(record) {
    if (!canManage) {
      return
    }
    const confirmed = window.confirm(
      `Remove the cut of ${record.quantityKg} kg from ${record.sourceStockCode} into ${record.outputStockCode}? Stock will be reversed.`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeleteCuttingRecord?.(record.id)
    setCuttingStatus(result?.message ?? '')
  }

  function handleSaveShift(event) {
    event.preventDefault()
    if (!canManage) {
      setStatus('You do not have permission to record carding shifts.')
      return
    }
    const result = onSaveCardingShift({
      id: editingShiftId,
      date: shiftDate,
      shiftNumber,
      sourceStockCode: shiftSourceStockCode,
      supervisorId,
      attendantIds,
    })
    if (!result.ok) {
      setStatus(result.message)
      return
    }
    const advisory = warnings.length > 0 ? `Warning: ${warnings.join(' ')} ` : ''
    setStatus(`${advisory}${result.message}`)
    if (!editingShiftId && result.shiftId) {
      setLineShiftId(result.shiftId)
      setSourceStockCode(shiftSourceStockCode)
      setShowLineEntry(true)
      openSection('record-output')
    } else {
      setShowRegister(true)
      openSection('shifts')
    }
    resetShiftForm()
  }

  function handleDeleteShift(shift) {
    if (!canManage) {
      return
    }
    const lineCount = shift.lines?.length ?? 0
    const confirmed = window.confirm(
      lineCount > 0
        ? `Delete shift ${shift.shiftNumber} on ${formatDisplayDate(shift.date)} and its ${lineCount} output record${lineCount === 1 ? '' : 's'}? Stock will be reversed.`
        : `Delete shift ${shift.shiftNumber} on ${formatDisplayDate(shift.date)}?`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeleteCardingShift(shift.id)
    setStatus(result.message)
    if (result.ok && editingShiftId === shift.id) {
      resetShiftForm()
    }
  }

  function handleSaveLine(event) {
    event.preventDefault()
    if (!canManage) {
      setStatus('You do not have permission to record carding output.')
      return
    }
    if (!activeLineShiftId) {
      setStatus('Start a carding shift before recording output.')
      return
    }
    const result = onSaveCardingLine({
      shiftId: activeLineShiftId,
      lineId: editingLineId,
      sourceStockCode: activeShift?.sourceStockCode || sourceStockCode,
      towKg,
      baleWeights,
      runtimeHours: runtimeValue,
    })
    if (!result.ok) {
      setStatus(result.message)
      return
    }
    setPrintableBales(result.bales ?? [])
    setStatus(result.message)
    resetLineForm()
    setShowLineEntry(false)
    setShowRegister(true)
    openSection('shifts')
  }

  function handlePrintBales(bales) {
    const result = onPrintCardingLabels?.(bales)
    if (result?.message) {
      setStatus(result.message)
    }
  }

  function handleDeleteLine(shift, line) {
    if (!canManage) {
      return
    }
    const confirmed = window.confirm(
      `Remove ${line.outputKg} kg carded fibre${
        usesCardingTowRecording(line) ? ` and ${line.towKg} kg TOW` : ''
      } from ${line.sourceStockCode} on shift ${shift.shiftNumber}? Stock will be reversed.`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeleteCardingLine(shift.id, line.id)
    setStatus(result.message)
    if (result.ok && editingLineId === line.id) {
      resetLineForm()
    }
  }

  const viewingAttendance = attendanceRows.find((row) => row.id === attendanceViewingEmployeeId)
  const listedShifts = [
    ...waitingShifts,
    ...filteredShifts.filter((shift) => !waitingShifts.some((item) => item.id === shift.id)),
  ]
  const shiftChoices = [...cardingShifts].sort((a, b) => {
    if (shiftNeedsOutput(a) !== shiftNeedsOutput(b)) {
      return shiftNeedsOutput(a) ? -1 : 1
    }
    return a.date === b.date
      ? Number(b.shiftNumber) - Number(a.shiftNumber)
      : b.date.localeCompare(a.date)
  })
  const teamToClock = employees
    .filter(
      (employee) => employee.role === 'carding-supervisor' || employee.role === 'carding-attendant',
    )
    .slice()
    .sort((a, b) => compareEmployeesByName(a, b))

  async function handleClockTeamMember(employeeId, eventType) {
    if (!canClockStaff || !onClockEmployee) {
      return
    }
    setClockingEmployeeId(employeeId)
    setClockStatus('')
    try {
      const result = await onClockEmployee(employeeId, eventType)
      setClockStatus(result?.message ?? '')
    } finally {
      setClockingEmployeeId('')
    }
  }

  return (
    <section className="panel">
      <h2>Cutting and carding</h2>
      <p>
        Purified fibre is cut to a length first. 100 kg of 2026-024-PUR cut to 40 mm becomes
        2026-024-CUT40. A carding shift uses one of those cut stocks, and that stock sets the
        length, so 2026-024-CUT40 is carded as 2026-024-CAR40. Each bound bale is weighed and
        coded, for example 2026-024-CAR40-86 for an 86 kg bale. Stock lists those bales together
        as 2026-024-CAR40. Empty the TOW bags at the end of the shift and weigh the discarded
        fibre. Runtime is the hours the line ran; production rate is carded kilograms per
        runtime hour.
      </p>

      <div className="form-grid">
        <label>
          Batch Filter
          <select
            value={selectedBatchFilter}
            onChange={(event) => onSelectedBatchFilterChange(event.target.value)}
          >
            <option value="all">Date filtered records</option>
            {availableBatches.map((batch) => (
              <option key={batch} value={batch}>
                {batch}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => onDateFromChange(event.target.value)}
            disabled={selectedBatchFilter !== 'all'}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={dateTo}
            onChange={(event) => onDateToChange(event.target.value)}
            disabled={selectedBatchFilter !== 'all'}
          />
        </label>
      </div>

      <div className="kpi-grid">
        <article className="card">
          <h3>Shifts</h3>
          <p>{filteredShifts.length}</p>
        </article>
        <article className="card">
          <h3>Carded Fibre</h3>
          <p>{Number(totalOutputKg.toFixed(1)).toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>TOW</h3>
          <p>{Number(totalTowKg.toFixed(1)).toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Runtime</h3>
          <p>
            {averageRuntimeHours == null
              ? '—'
              : `${Number(averageRuntimeHours.toFixed(1)).toLocaleString()} hr`}
          </p>
        </article>
        <article className="card">
          <h3>Production rate</h3>
          <p>{formatProductionRate(averageProductionRate)}</p>
        </article>
      </div>
      <p className="inline-hint">
        Runtime and production rate averages use the shifts in this view that have a runtime.
        Production rate is carded kilograms per runtime hour.
      </p>

      <CollapsibleSection
        sectionId="cut"
        title="Cut fibre"
        isOpen={showCutting}
        onToggle={() => setShowCutting((prev) => !prev)}
      >
        {canManage ? (
          <form className="form-grid" onSubmit={handleSaveCut}>
            <label>
              Purified stock
              <select
                value={cutSourceStockCode}
                onChange={(event) => setCutSourceStockCode(event.target.value)}
              >
                <option value="">Select PUR stock code</option>
                {purOptions.map((option) => (
                  <option key={option.stockCode} value={option.stockCode}>
                    {option.stockCode} ({Number(option.totalKg).toLocaleString()} kg)
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantity (kg)
              <input
                type="number"
                min="0"
                step="0.1"
                value={cutQuantityKg}
                onChange={(event) => setCutQuantityKg(event.target.value)}
              />
            </label>
            <label>
              Fibre length (mm)
              <input
                type="number"
                min="1"
                step="1"
                value={cutLength}
                onChange={(event) => setCutLength(event.target.value)}
              />
            </label>
            <p className="inline-hint">
              {previewCutCode
                ? `${cutQuantityKg ? `${Number(cutQuantityKg).toLocaleString()} kg of ` : ''}${cutSourceStockCode} cut to ${cutLength} mm is stocked as ${previewCutCode}.`
                : 'Choose the purified stock and the length. 40 mm from 2026-024-PUR is stocked as 2026-024-CUT40.'}
            </p>
            <div className="record-edit-actions">
              <button type="submit">Cut fibre</button>
            </div>
          </form>
        ) : (
          <p className="inline-hint">You do not have permission to record cutting.</p>
        )}
        {cuttingStatus ? <div className="placeholder">{cuttingStatus}</div> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>PUR</th>
                <th>kg</th>
                <th>Cut stock</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredCuts.map((record) => (
                <tr key={record.id}>
                  <td>{formatDisplayDate(record.date)}</td>
                  <td>{record.sourceStockCode}</td>
                  <td>{record.quantityKg}</td>
                  <td>{record.outputStockCode || cutGrade(record.fibreLength)}</td>
                  <td>
                    {canManage ? (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleDeleteCut(record)}
                      >
                        Delete
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {filteredCuts.length === 0 ? (
                <tr>
                  <td colSpan="5">No cut fibre in this view.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="start-shift"
        title={editingShiftId ? 'Edit Shift' : 'Start Shift'}
        isOpen={showShiftEntry}
        onToggle={() => setShowShiftEntry((prev) => !prev)}
        canExpand={canManage}
        deniedMessage="You do not have permission to record carding shifts."
      >
        <form className="form-grid" onSubmit={handleSaveShift}>
          <label>
            Date
            <input type="date" value={shiftDate} onChange={(event) => setShiftDate(event.target.value)} required />
          </label>
          <label>
            Shift Number
            <select value={shiftNumber} onChange={(event) => setShiftNumber(event.target.value)}>
              {SHIFT_NUMBERS.map((shift) => (
                <option key={shift} value={String(shift)}>
                  Shift {shift}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cut fibre stock
            <select
              value={shiftSourceStockCode}
              onChange={(event) => setShiftSourceStockCode(event.target.value)}
              disabled={lengthLocked && Boolean(shiftSourceStockCode)}
              required
            >
              <option value="">Select cut fibre stock</option>
              {shiftCutOptions.map((option) => (
                <option key={option.stockCode} value={option.stockCode}>
                  {option.stockCode} ({Number(option.totalKg).toLocaleString()} kg)
                </option>
              ))}
            </select>
          </label>
          <label>
            Carding Supervisor (optional, {editingShiftId ? 'all' : 'clocked in'})
            <select value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)}>
              <option value="">No supervisor</option>
              {supervisorChoices.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Carding Attendants ({editingShiftId ? 'all' : 'clocked in'})
            <div className="checklist">
              {attendantChoices.length === 0 ? (
                <span>No carding attendants are {editingShiftId ? 'on file' : 'clocked in'}.</span>
              ) : (
                attendantChoices.map((person) => (
                  <label key={person.id} className="check-item">
                    <span>{person.name}</span>
                    <input
                      type="checkbox"
                      checked={attendantIds.includes(person.id)}
                      onChange={() => toggleAttendant(person.id)}
                    />
                  </label>
                ))
              )}
            </div>
          </label>
          <p className="inline-hint">
            {shiftSourceStockCode && selectedCutLength
              ? `${shiftSourceStockCode} will be carded as ${cardedStockRoot(batchFromTraceableStockCode(shiftSourceStockCode), selectedCutLength)}.`
              : 'Select the cut fibre stock. Its length is the length carded on this shift.'}
            {lengthLocked ? ' The stock is fixed because carded output has already been recorded.' : ''}
            {' '}Leave the supervisor blank when the line is running without one.
          </p>
          {warnings.length > 0 ? (
            <div className="staffing-warning" role="alert">
              <strong>Staffing advisory</strong>
              <ul>
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
              <p>You can still save this shift.</p>
            </div>
          ) : null}
          <div className="record-edit-actions">
            <button type="submit">{editingShiftId ? 'Save Shift' : 'Start Shift'}</button>
            {editingShiftId ? (
              <button type="button" className="secondary-button" onClick={resetShiftForm}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="record-output"
        title={editingLineId ? 'Edit Output' : 'Record Output'}
        isOpen={showLineEntry}
        onToggle={() => setShowLineEntry((prev) => !prev)}
        canExpand={canManage}
        deniedMessage="You do not have permission to record carding output."
      >
        <form className="form-grid" onSubmit={handleSaveLine}>
          <label>
            Shift
            <select
              value={activeLineShiftId}
              onChange={(event) => {
                const nextId = event.target.value
                setLineShiftId(nextId)
                setEditingLineId('')
                const nextShift = cardingShifts.find((shift) => shift.id === nextId)
                if (nextShift?.sourceStockCode) {
                  setSourceStockCode(nextShift.sourceStockCode)
                }
                setRuntimeShiftId(nextId)
                setRuntimeHours(nextShift?.runtimeHours > 0 ? String(nextShift.runtimeHours) : '')
              }}
              disabled={Boolean(editingLineId)}
            >
              <option value="">Select shift</option>
              {shiftChoices.map((shift) => (
                <option key={shift.id} value={shift.id}>
                  {formatDisplayDate(shift.date)} · shift {shift.shiftNumber} ·{' '}
                  {shift.sourceStockCode || cardedGrade(shift.fibreLength)}
                  {shiftNeedsOutput(shift) ? ' · waiting for output' : ''}
                </option>
              ))}
            </select>
          </label>
          {activeShift?.sourceStockCode ? (
            <p className="inline-hint">
              Cut fibre stock: <strong>{activeShift.sourceStockCode}</strong>. This is carded as{' '}
              {cardedGrade(activeShift.fibreLength)}.
            </p>
          ) : (
          <label>
            Cut fibre stock
            <select value={sourceStockCode} onChange={(event) => setSourceStockCode(event.target.value)}>
              <option value="">
                {activeShift ? `Select ${cutGrade(activeShift.fibreLength) || 'CUT'} stock code` : 'Select CUT stock code'}
              </option>
              {cutOptions.map((option) => (
                <option key={option.stockCode} value={option.stockCode}>
                  {option.stockCode} ({Number(option.totalKg).toLocaleString()} kg)
                </option>
              ))}
            </select>
          </label>
          )}
          <label>
            Runtime (hours)
            <input
              type="number"
              min="0.1"
              max="24"
              step="0.1"
              value={runtimeValue}
              onChange={(event) => {
                setRuntimeShiftId(activeShift?.id ?? '')
                setRuntimeHours(event.target.value)
              }}
              required
            />
          </label>
          <label>
            TOW discarded (kg)
            <input
              type="number"
              min="0"
              step="0.1"
              value={towKg}
              onChange={(event) => setTowKg(event.target.value)}
              required
            />
          </label>
          <label className="full-width">
            Bale weights (kg)
            {baleWeights.map((weight, index) => (
              <div key={index} className="record-edit-actions">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={weight}
                  aria-label={`Bale ${index + 1} weight kg`}
                  placeholder={`Bale ${index + 1}`}
                  style={{ maxWidth: '12rem' }}
                  onChange={(event) => updateBaleWeight(index, event.target.value)}
                />
                <button type="button" className="secondary-button" onClick={() => removeBaleWeight(index)}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="secondary-button" onClick={addBaleWeight}>
              Add bale
            </button>
          </label>
          <p className="inline-hint">
            Empty the TOW bags and weigh the discarded fibre. Do not estimate cut fibre left in
            the machines.
            {previewRoot
              ? ` These bales will be listed together as ${previewRoot}${
                  previewOutputKg > 0 ? ` (${previewOutputKg.toLocaleString()} kg)` : ''
                }.`
              : activeShift
                ? ` Choose ${cutGrade(activeShift.fibreLength) || 'CUT'} stock to see the bale codes.`
                : ' Choose a shift and cut-fibre stock to see the bale codes.'}
            {previewBales.length > 0 ? ` Labels: ${previewBales.join(', ')}.` : ''}
            {Number(runtimeValue) > 0
              ? ` Runtime ${formatCardingRuntimeHours(runtimeValue)} hr. Production rate ${formatCardingProductionRate(otherShiftOutputKg + previewOutputKg, runtimeValue)}.`
              : ' Production rate is carded kg per runtime hour.'}
          </p>
          <div className="record-edit-actions">
            <button type="submit">{editingLineId ? 'Save Output' : 'Add Output'}</button>
            {editingLineId ? (
              <button type="button" className="secondary-button" onClick={resetLineForm}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
        {status ? <div className="placeholder">{status}</div> : null}
        {printableBales.length > 0 ? (
          <div className="record-edit-actions">
            <button type="button" onClick={() => handlePrintBales(printableBales)}>
              Print labels
            </button>
          </div>
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="shifts"
        title="Shifts"
        isOpen={showRegister}
        onToggle={() => setShowRegister((prev) => !prev)}
      >
        {waitingShifts.length > 0 ? (
          <p className="inline-hint">
            {waitingShifts.length} carding shift{waitingShifts.length === 1 ? '' : 's'} still need
            output and stay on this list even though their date is outside the current filter.
          </p>
        ) : null}
        {status ? <div className="placeholder">{status}</div> : null}
        {listedShifts.length === 0 ? <p>No carding shifts in this view.</p> : null}
        {listedShifts.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Shift number</th>
                  <th>Batch</th>
                  <th>Fibre length</th>
                  <th>Out (kg)</th>
                  <th>TOW (kg)</th>
                  <th>Runtime (hr)</th>
                  <th>Production rate</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {listedShifts.flatMap((shift) => {
                  const lines =
                    selectedBatchFilter === 'all'
                      ? shift.lines ?? []
                      : (shift.lines ?? []).filter(
                          (line) => normalizeBatchNumber(line.batchNumber) === selectedBatchFilter,
                        )
                  if (lines.length === 0) {
                    const batch =
                      normalizeBatchNumber(batchFromTraceableStockCode(shift.sourceStockCode)) ||
                      '—'
                    return [
                      <tr key={shift.id}>
                        <td>{formatDisplayDate(shift.date)}</td>
                        <td>{shift.shiftNumber}</td>
                        <td>{batch}</td>
                        <td>{formatFibreLengthMm(shift.fibreLength)}</td>
                        <td>—</td>
                        <td>—</td>
                        <td>{formatCardingRuntimeHours(shift.runtimeHours)}</td>
                        <td>—</td>
                        <td>
                          <div className="record-edit-actions">
                            {canManage ? (
                              <>
                                <button type="button" onClick={() => startEditingShift(shift)}>
                                  Edit shift
                                </button>
                                <button
                                  type="button"
                                  className="secondary-button"
                                  onClick={() => handleDeleteShift(shift)}
                                >
                                  Delete shift
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>,
                    ]
                  }
                  return lines.map((line, index) => (
                    <tr key={line.id}>
                      <td>{formatDisplayDate(shift.date)}</td>
                      <td>{shift.shiftNumber}</td>
                      <td>{normalizeBatchNumber(line.batchNumber) || '—'}</td>
                      <td>{formatFibreLengthMm(shift.fibreLength)}</td>
                      <td>{line.outputKg}</td>
                      <td>{usesCardingTowRecording(line) ? line.towKg : '—'}</td>
                      <td>{formatCardingRuntimeHours(shift.runtimeHours)}</td>
                      <td>{formatCardingProductionRate(line.outputKg, shift.runtimeHours)}</td>
                      <td>
                        <div className="record-edit-actions">
                          {line.bales?.length ? (
                            <button type="button" onClick={() => handlePrintBales(line.bales)}>
                              Print labels
                            </button>
                          ) : null}
                          {canManage ? (
                            <>
                              <button type="button" onClick={() => startEditingLine(shift, line)}>
                                Edit
                              </button>
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => handleDeleteLine(shift, line)}
                              >
                                Delete
                              </button>
                              {index === 0 ? (
                                <>
                                  <button type="button" onClick={() => startEditingShift(shift)}>
                                    Edit shift
                                  </button>
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => handleDeleteShift(shift)}
                                  >
                                    Delete shift
                                  </button>
                                </>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="attendance"
        title="Attendance"
        isOpen={showAttendance}
        onToggle={() => setShowAttendance((prev) => !prev)}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Days</th>
                <th>Shifts</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {attendanceRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.role}</td>
                  <td>{row.daysWorked}</td>
                  <td>{row.shifts}</td>
                  <td>
                    <button type="button" onClick={() => setAttendanceViewingEmployeeId(row.id)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {attendanceRows.length === 0 ? (
                <tr>
                  <td colSpan="5">No carding team attendance in this view.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {viewingAttendance ? (
          <div className="placeholder">
            {viewingAttendance.name} worked {viewingAttendance.shifts} shift
            {viewingAttendance.shifts === 1 ? '' : 's'} as {viewingAttendance.role.toLowerCase()} across{' '}
            {viewingAttendance.daysWorked} day{viewingAttendance.daysWorked === 1 ? '' : 's'}.
          </div>
        ) : null}
      </CollapsibleSection>
      {status && !showLineEntry ? <div className="placeholder">{status}</div> : null}
      {printableBales.length > 0 && !showLineEntry ? (
        <div className="record-edit-actions">
          <button type="button" onClick={() => handlePrintBales(printableBales)}>
            Print labels
          </button>
        </div>
      ) : null}

      {canClockStaff ? (
        <CollapsibleSection
          sectionId="clock"
          title="Clock the carding team"
          isOpen={showTeamClock}
          onToggle={() => setShowTeamClock((prev) => !prev)}
        >
          <p className="inline-hint">
            Clock carding supervisors and attendants in or out here. Attendants can be selected on
            a shift once they are clocked in.
          </p>
          {clockStatus ? <p className="inline-hint">{clockStatus}</p> : null}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {teamToClock.map((employee) => {
                  const clockedIn = clockedInIds.includes(employee.id)
                  return (
                    <tr key={employee.id}>
                      <td>{employee.name}</td>
                      <td>
                        {employee.role === 'carding-supervisor'
                          ? 'Carding Supervisor'
                          : 'Carding Attendant'}
                      </td>
                      <td>
                        <span className={clockedIn ? 'badge badge-on' : 'badge badge-off'}>
                          {clockedIn ? 'Clocked In' : 'Not Clocked In'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={clockingEmployeeId === employee.id}
                          onClick={() =>
                            handleClockTeamMember(employee.id, clockedIn ? 'clock_out' : 'clock_in')
                          }
                        >
                          {clockingEmployeeId === employee.id
                            ? 'Saving…'
                            : clockedIn
                              ? 'Clock out'
                              : 'Clock in'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {teamToClock.length === 0 ? (
                  <tr>
                    <td colSpan="4">No carding supervisors or attendants are on file.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>
      ) : null}
    </section>
  )
}
