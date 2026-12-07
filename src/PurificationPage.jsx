import { useMemo, useState } from 'react'
import { usePageSection } from './pageSection.js'
import { compareEmployeesByName } from './employeeFields.js'
import CollapsibleSection from './CollapsibleSection.jsx'
import {
  SHIFT_NUMBERS,
  batchFromTraceableStockCode,
  formatDisplayDate,
  formatEfficiencyRatio,
  isPpurLooseStockCode,
  isReceivablePurificationStock,
  nextPurificationRunNumber,
  normalizeBatchNumber,
  ppurStockCode,
  purificationOutputStockCode,
  selectBalesToBreak,
} from './fibreFinishing.js'

const EMPTY_FORM = {
  date: '',
  shiftNumber: '1',
  supervisorId: '',
  operatorIds: [],
  sourceStockCode: '',
  inputKg: '',
}

function staffingWarnings(supervisorId, operatorCount) {
  const warnings = []
  if (!supervisorId) {
    warnings.push('No reactor supervisor selected.')
  }
  if (operatorCount === 0) {
    warnings.push('No reactor operators selected.')
  }
  return warnings
}

function stockOptionsForEntry(looseStockOptions, selectedBatchFilter, currentCode, reserved) {
  const ubrOptions = (looseStockOptions ?? []).filter((item) => isPpurLooseStockCode(item.stockCode))
  const filtered =
    selectedBatchFilter === 'all'
      ? [...ubrOptions]
      : ubrOptions.filter((item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter)
  for (const code of [currentCode, reserved?.code].filter(Boolean)) {
    if (filtered.some((item) => item.stockCode === code)) {
      continue
    }
    const existing = ubrOptions.find((item) => item.stockCode === code)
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

export default function PurificationPage({
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  purificationRuns,
  purificationReceipts = [],
  looseStockOptions,
  receivableStockOptions = [],
  balingRecords = [],
  onSavePurificationRun,
  onRecordPurificationOutput,
  onClearPurificationOutput,
  onDeletePurificationRun,
  onSavePurificationReceipt,
  onDeletePurificationReceipt,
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
  const canManage = currentUserDataEntryPermissions.has('purification-entry')
  const [showReceipts, setShowReceipts] = useState(false)
  const [showEntry, setShowEntry] = useState(false)
  const [showOutput, setShowOutput] = useState(false)
  const [showRuns, setShowRuns] = useState(false)
  const [showAttendance, setShowAttendance] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [form, setForm] = useState({ ...EMPTY_FORM, date: dateTo })
  const [status, setStatus] = useState('')
  const [outputRunId, setOutputRunId] = useState('')
  const [outputKg, setOutputKg] = useState('')
  const [outputWeighedDate, setOutputWeighedDate] = useState(dateTo)
  const [outputStatus, setOutputStatus] = useState('')
  const [receiptStatus, setReceiptStatus] = useState('')
  const [receiptForm, setReceiptForm] = useState({
    date: dateTo,
    stockKey: '',
    quantityKg: '',
    baleCount: '',
  })
  const [attendanceViewingEmployeeId, setAttendanceViewingEmployeeId] = useState('')
  const [showTeamClock, setShowTeamClock] = useState(false)
  const [clockingEmployeeId, setClockingEmployeeId] = useState('')
  const [clockStatus, setClockStatus] = useState('')

  const clockedInSupervisors = employees
    .filter(
      (employee) => employee.role === 'reactor-supervisor' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)
  const clockedInOperators = employees
    .filter(
      (employee) => employee.role === 'reactor-operator' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)
  const allSupervisors = employees
    .filter(
      (employee) =>
        employee.role === 'reactor-supervisor' || employee.id === form.supervisorId,
    )
    .sort(compareEmployeesByName)
  const allOperators = employees
    .filter(
      (employee) =>
        employee.role === 'reactor-operator' || form.operatorIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)

  const sortRuns = (runs) =>
    runs.slice().sort((a, b) => {
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date)
      }
      if (Number(a.shiftNumber) !== Number(b.shiftNumber)) {
        return Number(b.shiftNumber) - Number(a.shiftNumber)
      }
      return Number(b.runNumber) - Number(a.runNumber)
    })
  const runNeedsDriedOutput = (run) => !(Number(run.outputKg) > 0)
  const filteredRuns = sortRuns(
    selectedBatchFilter === 'all'
      ? purificationRuns.filter((run) => run.date >= dateFrom && run.date <= dateTo)
      : purificationRuns.filter(
          (run) => normalizeBatchNumber(run.batchNumber) === selectedBatchFilter,
        ),
  )
  const waitingRuns = sortRuns(
    purificationRuns.filter((run) => {
      if (!runNeedsDriedOutput(run)) {
        return false
      }
      if (selectedBatchFilter !== 'all') {
        return normalizeBatchNumber(run.batchNumber) === selectedBatchFilter
          && !(run.date >= dateFrom && run.date <= dateTo)
      }
      return !(run.date >= dateFrom && run.date <= dateTo)
    }),
  )
  const listedRuns = [
    ...waitingRuns,
    ...filteredRuns.filter((run) => !waitingRuns.some((item) => item.id === run.id)),
  ]

  const totalOutputKg = filteredRuns.reduce((sum, run) => sum + (Number(run.outputKg) || 0), 0)
  const weighedInputKg = filteredRuns.reduce(
    (sum, run) => sum + (Number(run.outputKg) > 0 ? Number(run.inputKg) || 0 : 0),
    0,
  )
  const overallEfficiency = weighedInputKg > 0 ? totalOutputKg / weighedInputKg : null
  const nextRunNumber = nextPurificationRunNumber(purificationRuns, form.date, form.shiftNumber)
  const runsAlreadyOnShift = purificationRuns.filter(
    (run) => run.date === form.date && Number(run.shiftNumber) === Number(form.shiftNumber) && run.id !== editingId,
  ).length
  const warnings = staffingWarnings(form.supervisorId, form.operatorIds.length)
  const previewOutputCode = purificationOutputStockCode(form.sourceStockCode)
  const editingRun = purificationRuns.find((run) => run.id === editingId)
  const outputRun = purificationRuns.find((run) => run.id === outputRunId) ?? null
  const outputChoices = purificationRuns
    .filter((run) => !(Number(run.outputKg) > 0) || run.id === outputRunId)
    .slice()
    .sort((a, b) => {
      const aWaiting = !(Number(a.outputKg) > 0)
      const bWaiting = !(Number(b.outputKg) > 0)
      if (aWaiting !== bWaiting) {
        return aWaiting ? -1 : 1
      }
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date)
      }
      if (Number(a.shiftNumber) !== Number(b.shiftNumber)) {
        return Number(b.shiftNumber) - Number(a.shiftNumber)
      }
      return Number(b.runNumber) - Number(a.runNumber)
    })
  const ubrOptions = useMemo(
    () =>
      stockOptionsForEntry(looseStockOptions, selectedBatchFilter, form.sourceStockCode, {
        code: editingRun?.sourceStockCode ?? '',
        kg: Number(editingRun?.inputKg) || 0,
      }),
    [looseStockOptions, selectedBatchFilter, form.sourceStockCode, editingRun],
  )
  const receivableOptions = useMemo(() => {
    const options = (receivableStockOptions ?? []).filter(isReceivablePurificationStock)
    const filtered =
      selectedBatchFilter === 'all'
        ? options
        : options.filter((item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter)
    return filtered.slice().sort((a, b) => a.stockCode.localeCompare(b.stockCode))
  }, [receivableStockOptions, selectedBatchFilter])
  const selectedReceipt = receivableOptions.find(
    (option) => `${option.stockForm}|${option.stockCode}` === receiptForm.stockKey,
  )
  const receivingBales = selectedReceipt?.stockForm === 'Baled'
  const baleBreakPlan =
    receivingBales && Number(receiptForm.baleCount) > 0
      ? selectBalesToBreak(balingRecords, selectedReceipt.stockCode, receiptForm.baleCount)
      : null
  const filteredReceipts = (
    selectedBatchFilter === 'all'
      ? purificationReceipts.filter((receipt) => receipt.date >= dateFrom && receipt.date <= dateTo)
      : purificationReceipts.filter(
          (receipt) => normalizeBatchNumber(receipt.batchNumber) === selectedBatchFilter,
        )
  )
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
  const supervisorChoices = editingId ? allSupervisors : clockedInSupervisors
  const operatorChoices = editingId ? allOperators : clockedInOperators

  const attendanceRows = Object.values(
    filteredRuns.reduce((map, run) => {
      if (run.supervisorId) {
        if (!map[run.supervisorId]) {
          map[run.supervisorId] = {
            id: run.supervisorId,
            name: run.supervisorName || run.supervisorId,
            role: 'Reactor Supervisor',
            dates: new Set(),
            runs: 0,
          }
        }
        map[run.supervisorId].dates.add(run.date)
        map[run.supervisorId].runs += 1
      }
      ;(run.operatorIds ?? []).forEach((id, index) => {
        if (!map[id]) {
          map[id] = {
            id,
            name: run.operatorNames?.[index] ?? id,
            role: 'Reactor Operator',
            dates: new Set(),
            runs: 0,
          }
        }
        map[id].dates.add(run.date)
        map[id].runs += 1
      })
      return map
    }, {}),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      daysWorked: item.dates.size,
      runs: item.runs,
    }))
    .sort((a, b) => b.daysWorked - a.daysWorked || a.name.localeCompare(b.name))

  function handleReceiveStock(event) {
    event.preventDefault()
    const result = onSavePurificationReceipt?.({
      date: receiptForm.date,
      quantityKg: receiptForm.quantityKg,
      baleCount: receiptForm.baleCount,
      sourceStockCode: selectedReceipt?.stockCode ?? '',
      stockForm: selectedReceipt?.stockForm ?? '',
    })
    setReceiptStatus(result?.message ?? 'Could not receive stock.')
    if (result?.ok) {
      setReceiptForm((prev) => ({ ...prev, stockKey: '', quantityKg: '', baleCount: '' }))
    }
  }

  function handleDeleteReceipt(receipt) {
    const confirmed = window.confirm(
      `Remove the receipt of ${receipt.quantityKg} kg from ${receipt.sourceStockCode}? The fibre will leave ${receipt.outputStockCode}.`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeletePurificationReceipt?.(receipt.id)
    setReceiptStatus(result?.message ?? 'Could not remove the receipt.')
  }

  function updateForm(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function toggleOperator(employeeId) {
    setForm((prev) => ({
      ...prev,
      operatorIds: prev.operatorIds.includes(employeeId)
        ? prev.operatorIds.filter((id) => id !== employeeId)
        : [...prev.operatorIds, employeeId],
    }))
  }

  function startEditing(run) {
    setEditingId(run.id)
    setForm({
      date: run.date,
      shiftNumber: String(run.shiftNumber),
      supervisorId: run.supervisorId ?? '',
      operatorIds: [...(run.operatorIds ?? [])],
      sourceStockCode: run.sourceStockCode ?? '',
      inputKg: run.inputKg > 0 ? String(run.inputKg) : '',
    })
    setStatus('')
    setShowEntry(true)
    openSection('create-run')
  }

  function cancelEditing() {
    setEditingId('')
    setForm({ ...EMPTY_FORM, date: dateTo })
    setStatus('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!canManage) {
      setStatus('You do not have permission to record purification runs.')
      return
    }
    const result = onSavePurificationRun({
      id: editingId,
      date: form.date,
      shiftNumber: form.shiftNumber,
      supervisorId: form.supervisorId,
      operatorIds: form.operatorIds,
      sourceStockCode: form.sourceStockCode,
      inputKg: form.inputKg,
    })
    if (!result.ok) {
      setStatus(result.message)
      return
    }
    const advisory = warnings.length > 0 ? `Warning: ${warnings.join(' ')} ` : ''
    setStatus(`${advisory}${result.message}`)
    setEditingId('')
    setForm({ ...EMPTY_FORM, date: form.date, shiftNumber: form.shiftNumber })
    setShowRuns(true)
    openSection('runs')
  }

  function handleDelete(run) {
    if (!canManage) {
      return
    }
    const confirmed = window.confirm(
      `Delete shift ${run.shiftNumber} run ${run.runNumber} on ${formatDisplayDate(run.date)}? Stock from this run will be reversed.`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeletePurificationRun(run.id)
    setStatus(result.message)
    if (result.ok && editingId === run.id) {
      cancelEditing()
    }
    if (result.ok && outputRunId === run.id) {
      resetOutputForm()
    }
  }

  function resetOutputForm(message = '') {
    setOutputRunId('')
    setOutputKg('')
    setOutputWeighedDate(dateTo)
    setOutputStatus(message)
  }

  function startRecordingOutput(run) {
    setOutputRunId(run.id)
    setOutputKg(run.outputKg > 0 ? String(run.outputKg) : '')
    setOutputWeighedDate(run.outputWeighedDate || dateTo)
    setOutputStatus('')
    setShowOutput(true)
    openSection('dried-output')
  }

  function handleRecordOutput(event) {
    event.preventDefault()
    if (!canManage) {
      setOutputStatus('You do not have permission to record purification output.')
      return
    }
    const result = onRecordPurificationOutput?.({
      runId: outputRunId,
      outputKg,
      weighedDate: outputWeighedDate,
    })
    if (!result?.ok) {
      setOutputStatus(result?.message ?? 'Could not record the dried output.')
      return
    }
    resetOutputForm(result.message)
    setShowRuns(true)
    openSection('runs')
  }

  function handleClearOutput(run) {
    if (!canManage) {
      return
    }
    const confirmed = window.confirm(
      `Clear the dried output for shift ${run.shiftNumber} run ${run.runNumber}? The purified fibre will leave stock, and the run can be weighed again.`,
    )
    if (!confirmed) {
      return
    }
    const result = onClearPurificationOutput?.(run.id)
    setOutputStatus(result?.message ?? 'Could not clear the dried output.')
    if (result?.ok && outputRunId === run.id) {
      resetOutputForm()
    }
  }

  const viewingAttendance = attendanceRows.find((row) => row.id === attendanceViewingEmployeeId)
  const teamToClock = employees
    .filter((employee) => employee.role === 'reactor-supervisor' || employee.role === 'reactor-operator')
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
      <h2>Purification</h2>
      <p>
        Fibre is received into purification before it goes into the reactor. Loose or baled
        unbrushed (UBR) and brushed (BRS) fibre can be received. Bales are broken, and the fibre
        is held together as PPUR for that batch. Reactor runs then take PPUR fibre. Record the run
        when the fibre goes in. The purified weight is added to that run later, once the fibre has
        dried and can be weighed. Efficiency is purified kg divided by the PPUR that went in. Two
        runs are expected on each shift.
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
          <h3>Runs</h3>
          <p>{filteredRuns.length}</p>
        </article>
        <article className="card">
          <h3>Fibre Purified</h3>
          <p>{Number(totalOutputKg.toFixed(1)).toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Efficiency</h3>
          <p>{formatEfficiencyRatio(overallEfficiency)}</p>
        </article>
      </div>

      <CollapsibleSection
        sectionId="stock-received"
        title="Stock received"
        isOpen={showReceipts}
        onToggle={() => setShowReceipts((prev) => !prev)}
      >
        {canManage ? (
        <>
        <form className="form-grid" onSubmit={handleReceiveStock}>
          <label>
            Date
            <input
              type="date"
              value={receiptForm.date}
              onChange={(event) => setReceiptForm((prev) => ({ ...prev, date: event.target.value }))}
              required
            />
          </label>
          <label>
            Stock
            <select
              value={receiptForm.stockKey}
              onChange={(event) =>
                setReceiptForm((prev) => ({
                  ...prev,
                  stockKey: event.target.value,
                  quantityKg: '',
                  baleCount: '',
                }))
              }
              required
            >
              <option value="">Select UBR or BRS stock</option>
              {receivableOptions.map((option) => (
                <option key={`${option.stockForm}|${option.stockCode}`} value={`${option.stockForm}|${option.stockCode}`}>
                  {option.stockForm} · {option.stockCode} ({Number(option.totalKg).toLocaleString()} kg
                  {option.quantityLabel ? `, ${option.quantityLabel} bales` : ''})
                </option>
              ))}
            </select>
          </label>
          <label>
            {receivingBales ? 'Number of bales' : 'Kilograms received'}
            <input
              type="number"
              min={receivingBales ? '1' : '0.1'}
              step={receivingBales ? '1' : '0.1'}
              value={receivingBales ? receiptForm.baleCount : receiptForm.quantityKg}
              onChange={(event) =>
                setReceiptForm((prev) =>
                  receivingBales
                    ? { ...prev, baleCount: event.target.value }
                    : { ...prev, quantityKg: event.target.value },
                )
              }
              required
            />
          </label>
          <p className="inline-hint">
            {selectedReceipt
              ? `This fibre will be stocked as ${ppurStockCode(selectedReceipt.batchNumber)}.`
              : 'Received fibre is stocked as PPUR for the batch, for example 2026-024-PPUR.'}
            {receivingBales && !receiptForm.baleCount
              ? ' Enter how many bales to break. The kilograms are calculated from those bales.'
              : ''}
            {baleBreakPlan?.error
              ? ` ${baleBreakPlan.error}`
              : baleBreakPlan?.quantityKg
                ? ` ${baleBreakPlan.baleCount} bale${baleBreakPlan.baleCount === 1 ? '' : 's'} = ${baleBreakPlan.quantityKg} kg.`
                : ''}
          </p>
          <div className="record-edit-actions">
            <button type="submit">Receive stock</button>
          </div>
        </form>
        {receiptStatus ? <div className="placeholder">{receiptStatus}</div> : null}
        </>
        ) : (
          <p>You do not have permission to receive purification stock.</p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>From</th>
                <th>Form</th>
                <th>Bales</th>
                <th>Kg</th>
                <th>PPUR</th>
                <th>Received by</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredReceipts.map((receipt) => (
                <tr key={receipt.id}>
                  <td>{formatDisplayDate(receipt.date)}</td>
                  <td>{receipt.sourceStockCode}</td>
                  <td>{receipt.sourceStockForm}</td>
                  <td>{receipt.baleCount > 0 ? receipt.baleCount : '—'}</td>
                  <td>{receipt.quantityKg}</td>
                  <td>{receipt.outputStockCode}</td>
                  <td>{receipt.receivedByName || '—'}</td>
                  <td>
                    {canManage ? (
                      <button type="button" className="secondary-button" onClick={() => handleDeleteReceipt(receipt)}>
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {filteredReceipts.length === 0 ? (
                <tr>
                  <td colSpan="8">No stock has been received in this view.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="create-run"
        title={editingId ? 'Edit Run' : 'Create Run'}
        isOpen={showEntry}
        onToggle={() => setShowEntry((prev) => !prev)}
        canExpand={canManage}
        deniedMessage="You do not have permission to record purification runs."
      >
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            Date
            <input
              type="date"
              value={form.date}
              onChange={(event) => updateForm('date', event.target.value)}
              required
            />
          </label>
          <label>
            Shift Number
            <select
              value={form.shiftNumber}
              onChange={(event) => updateForm('shiftNumber', event.target.value)}
            >
              {SHIFT_NUMBERS.map((shift) => (
                <option key={shift} value={String(shift)}>
                  Shift {shift}
                </option>
              ))}
            </select>
          </label>
          <label>
            Run Number
            <input
              value={
                editingId
                  ? String(purificationRuns.find((run) => run.id === editingId)?.runNumber ?? '')
                  : String(nextRunNumber)
              }
              readOnly
            />
          </label>
          <label>
            Reactor Supervisor ({editingId ? 'all' : 'clocked in'})
            <select
              value={form.supervisorId}
              onChange={(event) => updateForm('supervisorId', event.target.value)}
            >
              <option value="">Select supervisor</option>
              {supervisorChoices.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reactor Operators ({editingId ? 'all' : 'clocked in'})
            <div className="checklist">
              {operatorChoices.length === 0 ? (
                <span>No reactor operators are {editingId ? 'on file' : 'clocked in'}.</span>
              ) : (
                operatorChoices.map((person) => (
                  <label key={person.id} className="check-item">
                    <span>{person.name}</span>
                    <input
                      type="checkbox"
                      checked={form.operatorIds.includes(person.id)}
                      onChange={() => toggleOperator(person.id)}
                    />
                  </label>
                ))
              )}
            </div>
          </label>
          <label>
            Pre-purification stock
            <select
              value={form.sourceStockCode}
              onChange={(event) => updateForm('sourceStockCode', event.target.value)}
            >
              <option value="">Select PPUR stock code</option>
              {ubrOptions.map((option) => (
                <option key={option.stockCode} value={option.stockCode}>
                  {option.stockCode} ({Number(option.totalKg).toLocaleString()} kg)
                </option>
              ))}
            </select>
          </label>
          <label>
            Pre-purification fibre (kg)
            <input
              type="number"
              min="0"
              step="0.1"
              value={form.inputKg}
              onChange={(event) => updateForm('inputKg', event.target.value)}
            />
          </label>
          <p className="inline-hint">
            {editingId
              ? `Editing shift ${form.shiftNumber} run ${
                  purificationRuns.find((run) => run.id === editingId)?.runNumber ?? ''
                }.`
              : runsAlreadyOnShift === 0
                ? `This will be run ${nextRunNumber} on shift ${form.shiftNumber}.`
                : `This shift already has ${runsAlreadyOnShift} run${
                    runsAlreadyOnShift === 1 ? '' : 's'
                  }. This entry will be run ${nextRunNumber}.`}
            {runsAlreadyOnShift >= 2 && !editingId
              ? ' This shift already has the two runs usually expected. You can still add another.'
              : ''}
            {previewOutputCode
              ? ` Once it has dried, the weighed fibre will be stocked as ${previewOutputCode}.`
              : ' Dried purified fibre is stocked as PUR for the batch, for example 2026-024-PUR.'}
          </p>
          {warnings.length > 0 ? (
            <div className="staffing-warning" role="alert">
              <strong>Staffing advisory</strong>
              <ul>
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
              <p>You can still save this run.</p>
            </div>
          ) : null}
          <div className="record-edit-actions">
            <button type="submit">{editingId ? 'Save Changes' : 'Save Run'}</button>
            {editingId ? (
              <button type="button" className="secondary-button" onClick={cancelEditing}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
        {status ? <div className="placeholder">{status}</div> : null}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="dried-output"
        title={outputRun && Number(outputRun.outputKg) > 0 ? 'Edit Dried Output' : 'Record Dried Output'}
        isOpen={showOutput}
        onToggle={() => setShowOutput((prev) => !prev)}
        canExpand={canManage}
        deniedMessage="You do not have permission to record purification output."
      >
        <form className="form-grid" onSubmit={handleRecordOutput}>
          <label>
            Reactor run
            <select
              value={outputRunId}
              onChange={(event) => {
                const nextId = event.target.value
                const nextRun = purificationRuns.find((run) => run.id === nextId)
                setOutputRunId(nextId)
                setOutputKg(nextRun?.outputKg > 0 ? String(nextRun.outputKg) : '')
                setOutputWeighedDate(nextRun?.outputWeighedDate || dateTo)
              }}
              disabled={Boolean(outputRun && Number(outputRun.outputKg) > 0)}
            >
              <option value="">Select a run waiting to be weighed</option>
              {outputChoices.map((run) => (
                <option key={run.id} value={run.id}>
                  {formatDisplayDate(run.date)} | Shift {run.shiftNumber} | Run {run.runNumber} |{' '}
                  {run.sourceStockCode || 'No stock'} | {run.inputKg} kg in
                  {Number(run.outputKg) > 0 ? '' : ' | waiting for output'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Weighing date
            <input
              type="date"
              value={outputWeighedDate}
              onChange={(event) => setOutputWeighedDate(event.target.value)}
              required
            />
          </label>
          <label>
            Dried purified fibre (kg)
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={outputKg}
              onChange={(event) => setOutputKg(event.target.value)}
              required
            />
          </label>
          <p className="inline-hint">
            {outputRun
              ? `This weight is applied to shift ${outputRun.shiftNumber} run ${outputRun.runNumber} and stocked as ${
                  outputRun.outputStockCode || purificationOutputStockCode(outputRun.sourceStockCode)
                }.${
                  outputKg
                    ? ` Efficiency ${formatEfficiencyRatio(
                        efficiencyPreview(outputRun.inputKg, outputKg),
                      )}.`
                    : ''
                }`
              : 'Choose the reactor run, then enter the weight once the fibre has dried.'}
          </p>
          <div className="record-edit-actions">
            <button type="submit">
              {outputRun && Number(outputRun.outputKg) > 0 ? 'Save dried output' : 'Record dried output'}
            </button>
            {outputRunId ? (
              <button type="button" className="secondary-button" onClick={() => resetOutputForm()}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
        {outputChoices.length === 0 ? (
          <p className="inline-hint">Every reactor run in the list already has a dried weight.</p>
        ) : null}
        {outputStatus ? <div className="placeholder">{outputStatus}</div> : null}
      </CollapsibleSection>

      <CollapsibleSection sectionId="runs" title="Runs" isOpen={showRuns} onToggle={() => setShowRuns((prev) => !prev)}>
        {waitingRuns.length > 0 ? (
          <p className="inline-hint">
            {waitingRuns.length} reactor run{waitingRuns.length === 1 ? '' : 's'} still need a dried weight
            and stay on this list even though their date is outside the current filter.
          </p>
        ) : null}
        {status ? <div className="placeholder">{status}</div> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Shift</th>
                <th>Run</th>
                <th>Team</th>
                <th>PPUR In</th>
                <th>In (kg)</th>
                <th>PUR Out</th>
                <th>Out (kg)</th>
                <th>Efficiency</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {listedRuns.map((run) => (
                <tr key={run.id}>
                  <td>
                    {formatDisplayDate(run.date)}
                    {waitingRuns.some((item) => item.id === run.id) ? ' · waiting' : ''}
                  </td>
                  <td>{run.shiftNumber}</td>
                  <td>{run.runNumber}</td>
                  <td>
                    {run.supervisorName || 'No supervisor'}
                    {run.operatorNames?.length ? `, ${run.operatorNames.join(', ')}` : ''}
                  </td>
                  <td>{run.sourceStockCode || '—'}</td>
                  <td>{run.inputKg > 0 ? run.inputKg : '—'}</td>
                  <td>{run.outputStockCode || '—'}</td>
                  <td>{run.outputKg > 0 ? run.outputKg : 'Pending'}</td>
                  <td>{run.outputKg > 0 ? formatEfficiencyRatio(run.efficiency) : 'Pending'}</td>
                  <td>
                    {canManage ? (
                      <div className="record-edit-actions">
                        <button type="button" onClick={() => startRecordingOutput(run)}>
                          {run.outputKg > 0 ? 'Edit output' : 'Record output'}
                        </button>
                        {run.outputKg > 0 ? (
                          <button type="button" className="secondary-button" onClick={() => handleClearOutput(run)}>
                            Clear output
                          </button>
                        ) : null}
                        <button type="button" onClick={() => startEditing(run)}>
                          Edit run
                        </button>
                        <button type="button" className="secondary-button" onClick={() => handleDelete(run)}>
                          Delete
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
              {listedRuns.length === 0 ? (
                <tr>
                  <td colSpan="10">No purification runs in this view.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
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
                <th>Runs</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {attendanceRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.role}</td>
                  <td>{row.daysWorked}</td>
                  <td>{row.runs}</td>
                  <td>
                    <button type="button" onClick={() => setAttendanceViewingEmployeeId(row.id)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {attendanceRows.length === 0 ? (
                <tr>
                  <td colSpan="5">No reactor team attendance in this view.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {viewingAttendance ? (
          <div className="placeholder">
            {viewingAttendance.name} worked {viewingAttendance.runs} run
            {viewingAttendance.runs === 1 ? '' : 's'} as {viewingAttendance.role.toLowerCase()} across{' '}
            {viewingAttendance.daysWorked} day{viewingAttendance.daysWorked === 1 ? '' : 's'}.
          </div>
        ) : null}
      </CollapsibleSection>

      {canClockStaff ? (
        <CollapsibleSection
          sectionId="clock"
          title="Clock the reactor team"
          isOpen={showTeamClock}
          onToggle={() => setShowTeamClock((prev) => !prev)}
        >
          <p className="inline-hint">
            Clock reactor supervisors and operators in or out here. They can be selected on a run
            once they are clocked in.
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
                        {employee.role === 'reactor-supervisor' ? 'Reactor Supervisor' : 'Reactor Operator'}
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
                    <td colSpan="4">No reactor supervisors or operators are on file.</td>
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

function efficiencyPreview(inputKg, outputKg) {
  const input = Number(inputKg)
  const output = Number(outputKg)
  if (!(input > 0) || !Number.isFinite(output) || output < 0) {
    return null
  }
  return output / input
}
