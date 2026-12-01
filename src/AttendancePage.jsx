import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchAttendanceEventsForPeriod } from './api/client.js'
import {
  COMPASSIONATE_LEAVE_DAYS_PER_YEAR,
  SICK_LEAVE_DAYS_PER_YEAR,
  countLeaveDays,
  formatLeaveDays,
  getAnnualLeaveEntitlement,
  getCompassionateLeaveEntitlement,
  getLeaveSummaryPeriod,
  getLeaveTypeLabel,
  isPermanentContractEnd,
  getSickLeaveEntitlement,
  LEAVE_TYPES,
  countWorkingDaysRemainingOnContract,
  summarizeLeaveForEmployee,
} from './leave.js'
import {
  OVER_UNDER_TIME_TYPES,
  formatHours,
  getOverUnderTimeLockMessage,
  getOverUnderTimeTypeLabel,
  isOverUnderTimeRecordLocked,
  summarizeOverUnderTimeForEmployee,
} from './overUnderTime.js'
import { compareEmployeesByName, compareEmployeeWorkNumbers } from './employeeFields.js'
import { getContractTypeLabel, getSeasonalGradeLabel } from './employeePay.js'
import { countDaysWorkedFromAttendance } from './payroll.js'
import { formatKenyaTime, toKenyaDateString } from './kenyaTime.js'
import { getEmployeeClockTimesForDay, calculateDayWorkedHours } from './attendanceProcessing.js'

function CollapsibleSection({ title, isOpen, onToggle, children }) {
  return (
    <section className="collapsible-section">
      <button type="button" className="section-toggle" onClick={onToggle}>
        <span>{title}</span>
        <span>{isOpen ? '▾' : '▸'}</span>
      </button>
      {isOpen && <div className="section-content">{children}</div>}
    </section>
  )
}

const NO_ROLE_OPTIONS = []

function formatDisplayDate(isoDate) {
  if (!isoDate) {
    return '—'
  }
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

export default function AttendancePage({
  employees,
  clockedInIds,
  onRefreshAttendance,
  attendanceRefreshing,
  dateFrom,
  dateTo,
  getRoleLabel = (role) => role,
  leaveRecords,
  overUnderTimeRecords = [],
  publicHolidays,
  payrollApprovals = {},
  onAddLeaveRecord,
  onRemoveLeaveRecord,
  onAddOverUnderTimeRecord,
  onUpdateOverUnderTimeRecord,
  onRemoveOverUnderTimeRecord,
  onAddPublicHoliday,
  onRemovePublicHoliday,
  readOnly = false,
  canAddEmployee = false,
  canOpenEmployeeRecord = false,
  roleOptions = NO_ROLE_OPTIONS,
  onUpdateEmployeeRole,
  canEditEmployeeRole = () => false,
  canClockStaff = false,
  onClockEmployee,
}) {
  const today = toKenyaDateString(new Date())
  const [showRegister, setShowRegister] = useState(false)
  const [showRecordLeave, setShowRecordLeave] = useState(false)
  const [showOverUnderTime, setShowOverUnderTime] = useState(false)
  const [showPublicHolidays, setShowPublicHolidays] = useState(false)
  const [periodFrom, setPeriodFrom] = useState(dateFrom)
  const [periodTo, setPeriodTo] = useState(dateTo)
  const [registerFilterMode, setRegisterFilterMode] = useState('date-range')
  const [registerRoleFilter, setRegisterRoleFilter] = useState('all')
  const [registerSortMode, setRegisterSortMode] = useState('name')
  const [periodAttendanceEvents, setPeriodAttendanceEvents] = useState([])
  const [periodLoading, setPeriodLoading] = useState(false)
  const [leaveEmployeeId, setLeaveEmployeeId] = useState('')
  const [leaveEmployeeSearch, setLeaveEmployeeSearch] = useState('')
  const [leaveEmployeePickerOpen, setLeaveEmployeePickerOpen] = useState(false)
  const [leaveType, setLeaveType] = useState('annual')
  const [leaveStartDate, setLeaveStartDate] = useState(today)
  const [leaveEndDate, setLeaveEndDate] = useState(today)
  const [leaveDaysOverride, setLeaveDaysOverride] = useState('')
  const [leaveStatus, setLeaveStatus] = useState('')
  const [outEditingId, setOutEditingId] = useState('')
  const [outEmployeeId, setOutEmployeeId] = useState('')
  const [outEmployeeSearch, setOutEmployeeSearch] = useState('')
  const [outEmployeePickerOpen, setOutEmployeePickerOpen] = useState(false)
  const [outAdjustmentType, setOutAdjustmentType] = useState('overtime')
  const [outHours, setOutHours] = useState('1')
  const [outDate, setOutDate] = useState(today)
  const [outStatus, setOutStatus] = useState('')
  const [holidayDate, setHolidayDate] = useState(today)
  const [holidayName, setHolidayName] = useState('')
  const [holidayStatus, setHolidayStatus] = useState('')
  const [holidayYear, setHolidayYear] = useState(today.slice(0, 4))
  const [employeeSearch, setEmployeeSearch] = useState('')
  const [showSearchResults, setShowSearchResults] = useState(false)
  const [clockingEmployeeId, setClockingEmployeeId] = useState('')
  const [clockStatus, setClockStatus] = useState('')
  const [roleStatus, setRoleStatus] = useState('')

  const clockedInCount = clockedInIds.length
  const sortedEmployees = useMemo(
    () => [...employees].sort(compareEmployeesByName),
    [employees],
  )
  const employeeSearchQuery = employeeSearch.trim().toLowerCase()
  const isSearchingEmployees = employeeSearchQuery.length > 0
  const employeeSearchResults = useMemo(() => {
    if (!employeeSearchQuery) {
      return []
    }
    return sortedEmployees.filter((employee) => {
      const searchableText = [
        employee.name,
        employee.id,
        employee.phone,
        employee.email,
        employee.position,
        getRoleLabel(employee.role),
      ]
        .map((value) => String(value ?? '').toLowerCase())
        .join(' ')
      return searchableText.includes(employeeSearchQuery)
    })
  }, [sortedEmployees, employeeSearchQuery, getRoleLabel])
  const calculatedLeaveDays = useMemo(
    () => countLeaveDays(leaveStartDate, leaveEndDate, publicHolidays),
    [leaveStartDate, leaveEndDate, publicHolidays],
  )
  const pendingLeaveDays =
    leaveDaysOverride !== '' && Number.isFinite(Number(leaveDaysOverride))
      ? Number(leaveDaysOverride)
      : calculatedLeaveDays
  const leaveEmployeeSearchQuery = leaveEmployeeSearch.trim().toLowerCase()
  const leaveEmployeeSearchResults = useMemo(() => {
    if (!leaveEmployeeSearchQuery) {
      return []
    }
    return sortedEmployees
      .filter((employee) => {
        const searchableText = [
          employee.name,
          employee.id,
          employee.phone,
          employee.email,
          employee.position,
          getRoleLabel(employee.role),
        ]
          .map((value) => String(value ?? '').toLowerCase())
          .join(' ')
        return searchableText.includes(leaveEmployeeSearchQuery)
      })
      .slice(0, 25)
  }, [sortedEmployees, leaveEmployeeSearchQuery, getRoleLabel])
  const selectedLeaveEmployee = useMemo(
    () => employees.find((employee) => employee.id === leaveEmployeeId) ?? null,
    [employees, leaveEmployeeId],
  )
  const outEmployeeSearchQuery = outEmployeeSearch.trim().toLowerCase()
  const outEmployeeSearchResults = useMemo(() => {
    if (!outEmployeeSearchQuery) {
      return []
    }
    return sortedEmployees
      .filter((employee) => {
        const searchableText = [
          employee.name,
          employee.id,
          employee.phone,
          employee.email,
          employee.position,
          getRoleLabel(employee.role),
        ]
          .map((value) => String(value ?? '').toLowerCase())
          .join(' ')
        return searchableText.includes(outEmployeeSearchQuery)
      })
      .slice(0, 25)
  }, [sortedEmployees, outEmployeeSearchQuery, getRoleLabel])
  const selectedOutEmployee = useMemo(
    () => employees.find((employee) => employee.id === outEmployeeId) ?? null,
    [employees, outEmployeeId],
  )

  const isDayMode = registerFilterMode === 'day'
  const selectedDay = periodFrom || today

  const loadPeriodAttendance = useCallback(async () => {
    const from = isDayMode ? selectedDay : periodFrom
    const to = isDayMode ? selectedDay : periodTo
    if (!from || !to) {
      setPeriodAttendanceEvents([])
      return
    }
    setPeriodLoading(true)
    try {
      const events = await fetchAttendanceEventsForPeriod(from, to)
      setPeriodAttendanceEvents(events)
    } catch {
      setPeriodAttendanceEvents([])
    } finally {
      setPeriodLoading(false)
    }
  }, [isDayMode, selectedDay, periodFrom, periodTo])

  useEffect(() => {
    if (!showRegister) {
      return
    }
    loadPeriodAttendance()
  }, [showRegister, loadPeriodAttendance])

  const registerRows = useMemo(() => {
    const leaveFrom = isDayMode ? selectedDay : periodFrom
    const leaveTo = isDayMode ? selectedDay : periodTo
    const rows = sortedEmployees.map((employee) => {
      const dayClockTimes = isDayMode
        ? getEmployeeClockTimesForDay(periodAttendanceEvents, employee.id, selectedDay)
        : null
      const hoursWorked = isDayMode
        ? calculateDayWorkedHours(periodAttendanceEvents, employee.id, selectedDay)
        : null

      if (isDayMode) {
        return {
          id: employee.id,
          name: employee.name,
          role: getRoleLabel(employee.role),
          roleValue: employee.role,
          clockInAt: dayClockTimes?.clockInAt ?? null,
          clockOutAt: dayClockTimes?.clockOutAt ?? null,
          clockOutIsAuto: dayClockTimes?.clockOutIsAuto ?? false,
          hoursWorked,
        }
      }

      const leavePeriod = getLeaveSummaryPeriod(
        employee,
        registerFilterMode,
        leaveFrom,
        leaveTo,
        today,
      )
      const leaveSummary = leavePeriod
        ? summarizeLeaveForEmployee(
            leaveRecords,
            employee.id,
            leavePeriod.from,
            leavePeriod.to,
            publicHolidays,
          )
        : { annual: 0, sick: 0, compassionate: 0, unpaid: 0 }
      const timeSummary = leavePeriod
        ? summarizeOverUnderTimeForEmployee(
            overUnderTimeRecords,
            employee.id,
            leavePeriod.from,
            leavePeriod.to,
          )
        : { overtime: 0, undertime: 0 }
      const contractDaysRemaining =
        registerFilterMode === 'contract-term'
          ? countWorkingDaysRemainingOnContract(employee.contractEndDate, publicHolidays, today)
          : null

      return {
        id: employee.id,
        name: employee.name,
        role: getRoleLabel(employee.role),
        roleValue: employee.role,
        clockedIn: clockedInIds.includes(employee.id),
        daysWorked: countDaysWorkedFromAttendance(
          periodAttendanceEvents,
          employee.id,
          leaveFrom,
          leaveTo,
        ),
        leaveSummary,
        timeSummary,
        contractDaysRemaining,
        permanentContract: isPermanentContractEnd(employee.contractEndDate),
        annualEntitlement: getAnnualLeaveEntitlement(employee),
        sickEntitlement: getSickLeaveEntitlement(
          employee.contractStartDate,
          employee.contractEndDate,
        ),
        compassionateEntitlement: getCompassionateLeaveEntitlement(
          employee.contractStartDate,
          employee.contractEndDate,
        ),
      }
    })

    if (registerSortMode === 'id') {
      return rows.sort((a, b) => compareEmployeeWorkNumbers(a, b))
    }
    return rows.sort((a, b) => compareEmployeesByName(a, b) || compareEmployeeWorkNumbers(a, b))
  }, [
    sortedEmployees,
    registerFilterMode,
    registerSortMode,
    isDayMode,
    selectedDay,
    periodFrom,
    periodTo,
    today,
    leaveRecords,
    overUnderTimeRecords,
    publicHolidays,
    clockedInIds,
    periodAttendanceEvents,
    getRoleLabel,
  ])

  const registerRoleChoices = useMemo(() => {
    const present = new Set(employees.map((employee) => employee.role).filter(Boolean))
    if (registerRoleFilter !== 'all') {
      present.add(registerRoleFilter)
    }
    const known = roleOptions.filter((option) => present.has(option.value))
    const extra = [...present]
      .filter((value) => !roleOptions.some((option) => option.value === value))
      .map((value) => ({ value, label: getRoleLabel(value) }))
    return [...known, ...extra].sort((a, b) => a.label.localeCompare(b.label))
  }, [employees, roleOptions, registerRoleFilter, getRoleLabel])

  const visibleRegisterRows =
    registerRoleFilter === 'all'
      ? registerRows
      : registerRows.filter((row) => row.roleValue === registerRoleFilter)
  const selectedRoleLabel =
    registerRoleChoices.find((option) => option.value === registerRoleFilter)?.label ??
    getRoleLabel(registerRoleFilter)

  const holidaysForYear = useMemo(
    () =>
      [...publicHolidays]
        .filter((holiday) => holiday.date?.startsWith(holidayYear))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [publicHolidays, holidayYear],
  )

  const recentLeaveRecords = useMemo(
    () =>
      [...leaveRecords]
        .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.recordedAt.localeCompare(a.recordedAt))
        .slice(0, 50),
    [leaveRecords],
  )

  const recentOverUnderTimeRecords = useMemo(
    () =>
      [...overUnderTimeRecords]
        .sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt))
        .slice(0, 50),
    [overUnderTimeRecords],
  )

  const periodOverUnderTimeSummary = useMemo(() => {
    const from = isDayMode ? selectedDay : periodFrom
    const to = isDayMode ? selectedDay : periodTo
    if (!from || !to || from > to) {
      return { overtime: 0, undertime: 0 }
    }
    return (overUnderTimeRecords ?? []).reduce(
      (totals, record) => {
        if (record.date < from || record.date > to) {
          return totals
        }
        const hours = Number(record.hours) || 0
        if (record.adjustmentType === 'overtime') {
          totals.overtime += hours
        } else if (record.adjustmentType === 'undertime') {
          totals.undertime += hours
        }
        return totals
      },
      { overtime: 0, undertime: 0 },
    )
  }, [overUnderTimeRecords, isDayMode, selectedDay, periodFrom, periodTo])

  async function handleRefresh() {
    await onRefreshAttendance()
    await loadPeriodAttendance()
  }

  function handleLeaveEmployeeSearchChange(value) {
    setLeaveEmployeeSearch(value)
    setLeaveEmployeePickerOpen(true)
    setLeaveEmployeeId('')
  }

  function selectLeaveEmployee(employee) {
    setLeaveEmployeeId(employee.id)
    setLeaveEmployeeSearch(`${employee.name} (${employee.id})`)
    setLeaveEmployeePickerOpen(false)
  }

  function resetOverUnderTimeForm() {
    setOutEditingId('')
    setOutEmployeeId('')
    setOutEmployeeSearch('')
    setOutAdjustmentType('overtime')
    setOutHours('1')
    setOutDate(today)
  }

  function handleOutEmployeeSearchChange(value) {
    setOutEmployeeSearch(value)
    setOutEmployeePickerOpen(true)
    setOutEmployeeId('')
  }

  function selectOutEmployee(employee) {
    setOutEmployeeId(employee.id)
    setOutEmployeeSearch(`${employee.name} (${employee.id})`)
    setOutEmployeePickerOpen(false)
  }

  function beginEditOverUnderTime(record) {
    const employee = employees.find((item) => item.id === record.employeeId)
    setOutEditingId(record.id)
    setOutEmployeeId(record.employeeId)
    setOutEmployeeSearch(
      employee ? `${employee.name} (${employee.id})` : String(record.employeeId),
    )
    setOutAdjustmentType(record.adjustmentType)
    setOutHours(String(record.hours))
    setOutDate(record.date)
    setOutStatus('')
    setShowOverUnderTime(true)
  }

  function handleRecordOverUnderTime(event) {
    event.preventDefault()
    setOutStatus('')
    const hours = Number(outHours)
    if (!outEmployeeId) {
      setOutStatus('Select an employee.')
      return
    }
    if (!outDate) {
      setOutStatus('Select the date of the under/overtime.')
      return
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setOutStatus('Enter a positive number of hours.')
      return
    }
    const employee = employees.find((item) => item.id === outEmployeeId)
    const candidate = {
      id: outEditingId || 'pending',
      employeeId: outEmployeeId,
      adjustmentType: outAdjustmentType,
      hours,
      date: outDate,
    }
    if (isOverUnderTimeRecordLocked(candidate, employee, payrollApprovals)) {
      setOutStatus(getOverUnderTimeLockMessage(candidate, employee, payrollApprovals))
      return
    }
    if (outEditingId) {
      const existing = overUnderTimeRecords.find((record) => record.id === outEditingId)
      if (existing && isOverUnderTimeRecordLocked(existing, employee, payrollApprovals)) {
        setOutStatus(getOverUnderTimeLockMessage(existing, employee, payrollApprovals))
        return
      }
      onUpdateOverUnderTimeRecord(outEditingId, {
        employeeId: outEmployeeId,
        adjustmentType: outAdjustmentType,
        hours,
        date: outDate,
      })
      setOutStatus(
        `Updated ${formatHours(hours)} hour(s) of ${getOverUnderTimeTypeLabel(outAdjustmentType).toLowerCase()}.`,
      )
    } else {
      onAddOverUnderTimeRecord({
        employeeId: outEmployeeId,
        adjustmentType: outAdjustmentType,
        hours,
        date: outDate,
      })
      setOutStatus(
        `Recorded ${formatHours(hours)} hour(s) of ${getOverUnderTimeTypeLabel(outAdjustmentType).toLowerCase()}.`,
      )
    }
    resetOverUnderTimeForm()
  }

  function handleRemoveOverUnderTime(record) {
    const employee = employees.find((item) => item.id === record.employeeId)
    if (isOverUnderTimeRecordLocked(record, employee, payrollApprovals)) {
      setOutStatus(getOverUnderTimeLockMessage(record, employee, payrollApprovals))
      return
    }
    onRemoveOverUnderTimeRecord(record.id)
    if (outEditingId === record.id) {
      resetOverUnderTimeForm()
    }
    setOutStatus('Removed under/overtime entry.')
  }

  function handleRecordLeave(event) {
    event.preventDefault()
    setLeaveStatus('')
    if (!leaveEmployeeId) {
      setLeaveStatus('Select an employee.')
      return
    }
    if (!leaveStartDate || !leaveEndDate) {
      setLeaveStatus('Enter leave start and end dates.')
      return
    }
    if (leaveStartDate > leaveEndDate) {
      setLeaveStatus('Leave end date must be on or after the start date.')
      return
    }
    if (pendingLeaveDays <= 0) {
      setLeaveStatus('The selected dates do not include any working leave days.')
      return
    }
    onAddLeaveRecord({
      employeeId: leaveEmployeeId,
      leaveType,
      startDate: leaveStartDate,
      endDate: leaveEndDate,
      days: pendingLeaveDays,
    })
    setLeaveStatus(`Recorded ${formatLeaveDays(pendingLeaveDays)} day(s) of ${getLeaveTypeLabel(leaveType).toLowerCase()}.`)
    setLeaveEmployeeId('')
    setLeaveEmployeeSearch('')
    setLeaveEndDate(leaveStartDate)
    setLeaveDaysOverride('')
  }

  function handleAddHoliday(event) {
    event.preventDefault()
    setHolidayStatus('')
    const name = holidayName.trim()
    if (!holidayDate) {
      setHolidayStatus('Select a holiday date.')
      return
    }
    if (!name) {
      setHolidayStatus('Enter a holiday name.')
      return
    }
    if (publicHolidays.some((holiday) => holiday.date === holidayDate)) {
      setHolidayStatus('A public holiday is already recorded on that date.')
      return
    }
    onAddPublicHoliday({ date: holidayDate, name })
    setHolidayName('')
    setHolidayStatus(`Added ${name} on ${formatDisplayDate(holidayDate)}.`)
    setHolidayYear(holidayDate.slice(0, 4))
  }

  async function handleClock(employeeId, eventType) {
    if (!canClockStaff || !onClockEmployee) {
      return
    }
    setClockingEmployeeId(employeeId)
    setClockStatus('')
    try {
      const result = await onClockEmployee(employeeId, eventType)
      setClockStatus(result?.message ?? '')
      if (result?.ok) {
        await loadPeriodAttendance()
      }
    } finally {
      setClockingEmployeeId('')
    }
  }

  const registerColumnCount =
    (isDayMode ? 6 : registerFilterMode === 'contract-term' ? 12 : 11) + (canClockStaff ? 1 : 0)

  const sickLeaveHeader =
    registerFilterMode === 'contract-term'
      ? `Sick leave (max ${formatLeaveDays(SICK_LEAVE_DAYS_PER_YEAR)} p.a., pro-rata)`
      : 'Sick leave'
  const compassionateLeaveHeader =
    registerFilterMode === 'contract-term'
      ? `Compassionate leave (max ${formatLeaveDays(COMPASSIONATE_LEAVE_DAYS_PER_YEAR)} p.a., pro-rata)`
      : 'Compassionate leave'

  return (
    <section className="panel">
      <h2>Attendance</h2>
      <p>
        Review clock-in status, record employee leave and under/overtime, and manage Kenyan public
        holidays. Leave days exclude Sundays and public holidays; Saturdays count as working days.
        Under/overtime entries feed wages and salaries payroll automatically.
      </p>

      <div className="employee-search-toolbar">
        <label className="employee-search-field">
          Search employees
          <input
            type="search"
            value={employeeSearch}
            onChange={(event) => {
              setEmployeeSearch(event.target.value)
              if (event.target.value.trim()) {
                setShowSearchResults(true)
              }
            }}
            placeholder="Name, work no, phone, email, position, or role"
          />
        </label>
        {isSearchingEmployees ? (
          <button type="button" className="secondary-button" onClick={() => setEmployeeSearch('')}>
            Clear search
          </button>
        ) : null}
        {canAddEmployee ? (
          <Link to="/employees/new" className="action-link">
            Add employee
          </Link>
        ) : null}
      </div>

      {isSearchingEmployees ? (
        <CollapsibleSection
          title={`Search results (${employeeSearchResults.length})`}
          isOpen={showSearchResults}
          onToggle={() => setShowSearchResults((open) => !open)}
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Work No</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Contract</th>
                  <th>Clock-in</th>
                  {canOpenEmployeeRecord ? <th>View details</th> : null}
                </tr>
              </thead>
              <tbody>
                {employeeSearchResults.map((employee) => (
                  <tr key={employee.id}>
                    <td>
                      <code>{employee.id}</code>
                    </td>
                    <td>{employee.name}</td>
                    <td>{getRoleLabel(employee.role)}</td>
                    <td>
                      {getContractTypeLabel(employee.contractType)}
                      {employee.contractType === 'seasonal' && employee.seasonalGrade
                        ? ` (${getSeasonalGradeLabel(employee.seasonalGrade)})`
                        : ''}
                    </td>
                    <td>
                      <span
                        className={
                          clockedInIds.includes(employee.id) ? 'badge badge-on' : 'badge badge-off'
                        }
                      >
                        {clockedInIds.includes(employee.id) ? 'Clocked In' : 'Not Clocked In'}
                      </span>
                    </td>
                    {canOpenEmployeeRecord ? (
                      <td>
                        <Link
                          to={`/employees/${employee.id}?from=${periodFrom}&to=${periodTo}`}
                          className="action-link"
                        >
                          View details
                        </Link>
                      </td>
                    ) : null}
                  </tr>
                ))}
                {employeeSearchResults.length === 0 ? (
                  <tr>
                    <td colSpan={canOpenEmployeeRecord ? 6 : 5}>No employees match your search.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>
      ) : null}

      <CollapsibleSection
        title="Register"
        isOpen={showRegister}
        onToggle={() => setShowRegister((prev) => !prev)}
      >
        <p className="inline-hint">
          <strong>{clockedInCount}</strong> of {employees.length} employees are clocked in right now.
          {isDayMode
            ? ' Day view shows clock-in, clock-out, and hours worked for the selected date (Kenya time).'
            : ' Days worked counts distinct clock-in days in the selected date range (Kenya time).'}
        </p>
        <div className="form-grid">
          <label>
            Period basis
            <select
              value={registerFilterMode}
              onChange={(event) => {
                const nextMode = event.target.value
                setRegisterFilterMode(nextMode)
                if (nextMode === 'day') {
                  const day = periodFrom || today
                  setPeriodFrom(day)
                  setPeriodTo(day)
                }
              }}
            >
              <option value="date-range">Date range</option>
              <option value="day">Day</option>
              <option value="contract-term">Contract term</option>
            </select>
          </label>
          {isDayMode ? (
            <label>
              Date
              <input
                type="date"
                value={selectedDay}
                onChange={(event) => {
                  const day = event.target.value
                  setPeriodFrom(day)
                  setPeriodTo(day)
                }}
              />
            </label>
          ) : (
            <>
              <label>
                From
                <input
                  type="date"
                  value={periodFrom}
                  onChange={(event) => setPeriodFrom(event.target.value)}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  value={periodTo}
                  onChange={(event) => setPeriodTo(event.target.value)}
                />
              </label>
            </>
          )}
          <label>
            Role
            <select
              value={registerRoleFilter}
              aria-label="Filter register by role"
              onChange={(event) => setRegisterRoleFilter(event.target.value)}
            >
              <option value="all">All roles</option>
              {registerRoleChoices.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={attendanceRefreshing || periodLoading}
          >
            {attendanceRefreshing || periodLoading ? 'Refreshing…' : 'Refresh clock-in status'}
          </button>
        </div>
        {registerFilterMode === 'contract-term' ? (
          <p className="inline-hint">
            Leave columns summarise days taken from each employee&apos;s contract start to the earlier
            of their contract end, today, and the &ldquo;To&rdquo; date above. Contract days remaining
            counts working days from today through contract end.
          </p>
        ) : isDayMode ? (
          <p className="inline-hint">
            Showing clock-in, clock-out, and hours worked for {formatDisplayDate(selectedDay)} (Kenya
            time). Auto clock-outs are marked.
          </p>
        ) : (
          <p className="inline-hint">
            Leave columns summarise days taken within the date range above.
          </p>
        )}
        <p className="inline-hint">
          {registerRoleFilter === 'all'
            ? 'Choose a role to show one group, for example harvesters.'
            : `Showing ${selectedRoleLabel} only.`}
          {employees.some((employee) => !readOnly && canEditEmployeeRole(employee))
            ? ' The role on each row can be changed when you have permission for that employee.'
            : ''}
          {canClockStaff
            ? ' Use Clock in or Clock out on a row. These times are recorded in Kenya time until the biometric machine is installed.'
            : ''}
        </p>
        {roleStatus ? <p className="inline-hint">{roleStatus}</p> : null}
        {clockStatus ? <p className="inline-hint">{clockStatus}</p> : null}
        {periodLoading ? (
          <p className="inline-hint">Loading attendance for the selected period…</p>
        ) : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <span className="table-heading-with-sort">
                    Work No
                    <button
                      type="button"
                      className={`table-sort-button${registerSortMode === 'id' ? ' is-active' : ''}`}
                      aria-label="Sort by work number"
                      aria-pressed={registerSortMode === 'id'}
                      onClick={() => setRegisterSortMode('id')}
                    >
                      #
                    </button>
                  </span>
                </th>
                <th>
                  <span className="table-heading-with-sort">
                    Name
                    <button
                      type="button"
                      className={`table-sort-button${registerSortMode === 'name' ? ' is-active' : ''}`}
                      aria-label="Sort by first name"
                      aria-pressed={registerSortMode === 'name'}
                      onClick={() => setRegisterSortMode('name')}
                    >
                      A–Z
                    </button>
                  </span>
                </th>
                <th>Role</th>
                {isDayMode ? (
                  <>
                    <th>Clock in</th>
                    <th>Clock out</th>
                    <th>Hours worked</th>
                  </>
                ) : (
                  <>
                    <th>Clock-in status</th>
                    <th>Days worked</th>
                    <th>Annual leave</th>
                    <th>{sickLeaveHeader}</th>
                    <th>{compassionateLeaveHeader}</th>
                    <th>Unpaid leave</th>
                    <th>Overtime hrs</th>
                    <th>Undertime hrs</th>
                    {registerFilterMode === 'contract-term' ? (
                      <th>Contract days remaining</th>
                    ) : null}
                  </>
                )}
                {canClockStaff ? <th>Clock</th> : null}
              </tr>
            </thead>
            <tbody>
              {visibleRegisterRows.map((row) => {
                const employee = employees.find((item) => item.id === row.id)
                const canEditRole = Boolean(
                  employee && !readOnly && canEditEmployeeRole(employee),
                )
                return (
                <tr key={row.id}>
                  <td>
                    <code>{row.id}</code>
                  </td>
                  <td>{row.name}</td>
                  <td>
                    {canEditRole ? (
                      <select
                        className="table-role-select"
                        aria-label={`Role for ${row.name}`}
                        value={row.roleValue ?? ''}
                        onChange={(event) => {
                          const nextRole = event.target.value
                          const result = onUpdateEmployeeRole?.(row.id, nextRole)
                          if (!result?.message) {
                            setRoleStatus('')
                            return
                          }
                          const hiddenByFilter =
                            result.ok &&
                            registerRoleFilter !== 'all' &&
                            nextRole !== registerRoleFilter
                          setRoleStatus(
                            hiddenByFilter
                              ? `${result.message} Hidden while this role filter is on.`
                              : result.message,
                          )
                        }}
                      >
                        {roleOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                        {row.roleValue &&
                        !roleOptions.some((option) => option.value === row.roleValue) ? (
                          <option value={row.roleValue}>{row.role}</option>
                        ) : null}
                      </select>
                    ) : (
                      row.role
                    )}
                  </td>
                  {isDayMode ? (
                    <>
                      <td>{formatKenyaTime(row.clockInAt)}</td>
                      <td>
                        {formatKenyaTime(row.clockOutAt)}
                        {row.clockOutAt && row.clockOutIsAuto ? ' (auto)' : ''}
                      </td>
                      <td>{Number(row.hoursWorked ?? 0).toFixed(2)}</td>
                    </>
                  ) : (
                    <>
                      <td>
                        <span className={row.clockedIn ? 'badge badge-on' : 'badge badge-off'}>
                          {row.clockedIn ? 'Clocked In' : 'Not Clocked In'}
                        </span>
                      </td>
                      <td>{row.daysWorked}</td>
                      <td>
                        {formatLeaveDays(row.leaveSummary.annual)}
                        {registerFilterMode === 'contract-term' && row.annualEntitlement != null
                          ? ` / ${formatLeaveDays(row.annualEntitlement)}`
                          : ''}
                      </td>
                      <td>
                        {formatLeaveDays(row.leaveSummary.sick)}
                        {registerFilterMode === 'contract-term' && row.sickEntitlement != null
                          ? ` / ${formatLeaveDays(row.sickEntitlement)}`
                          : ''}
                      </td>
                      <td>
                        {formatLeaveDays(row.leaveSummary.compassionate)}
                        {registerFilterMode === 'contract-term' &&
                        row.compassionateEntitlement != null
                          ? ` / ${formatLeaveDays(row.compassionateEntitlement)}`
                          : ''}
                      </td>
                      <td>{formatLeaveDays(row.leaveSummary.unpaid)}</td>
                      <td>{formatHours(row.timeSummary.overtime)}</td>
                      <td>{formatHours(row.timeSummary.undertime)}</td>
                      {registerFilterMode === 'contract-term' ? (
                        <td>
                          {row.contractDaysRemaining == null
                            ? row.permanentContract
                              ? 'Permanent'
                              : 'Open-ended'
                            : formatLeaveDays(row.contractDaysRemaining)}
                        </td>
                      ) : null}
                    </>
                  )}
                  {canClockStaff ? (
                    <td>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={clockingEmployeeId === row.id}
                        onClick={() =>
                          handleClock(
                            row.id,
                            clockedInIds.includes(row.id) ? 'clock_out' : 'clock_in',
                          )
                        }
                      >
                        {clockingEmployeeId === row.id
                          ? 'Saving…'
                          : clockedInIds.includes(row.id)
                            ? 'Clock out'
                            : 'Clock in'}
                      </button>
                    </td>
                  ) : null}
                </tr>
                )
              })}
              {visibleRegisterRows.length === 0 && (
                <tr>
                  <td colSpan={registerColumnCount}>
                    {registerRoleFilter === 'all'
                      ? 'No employees found.'
                      : `No ${selectedRoleLabel} employees found.`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Record leave"
        isOpen={showRecordLeave}
        onToggle={() => setShowRecordLeave((prev) => !prev)}
      >
        {readOnly ? (
          <p className="inline-hint">Director view: leave cannot be recorded or removed.</p>
        ) : (
          <form className="form-grid" onSubmit={handleRecordLeave}>
            <label className="employee-search-field employee-picker-field">
              Employee
              <div className="employee-picker">
                <input
                  type="search"
                  value={leaveEmployeeSearch}
                  onChange={(event) => handleLeaveEmployeeSearchChange(event.target.value)}
                  onFocus={() => setLeaveEmployeePickerOpen(true)}
                  onBlur={() => {
                    window.setTimeout(() => setLeaveEmployeePickerOpen(false), 150)
                  }}
                  placeholder="Search by name, work no, phone, email, or role"
                  autoComplete="off"
                  required={!leaveEmployeeId}
                />
                {leaveEmployeePickerOpen && leaveEmployeeSearchQuery ? (
                  <ul className="employee-picker-results" role="listbox">
                    {leaveEmployeeSearchResults.map((employee) => (
                      <li key={employee.id}>
                        <button
                          type="button"
                          role="option"
                          className="employee-picker-option"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => selectLeaveEmployee(employee)}
                        >
                          <span>{employee.name}</span>
                          <code>{employee.id}</code>
                        </button>
                      </li>
                    ))}
                    {leaveEmployeeSearchResults.length === 0 ? (
                      <li className="employee-picker-empty">No matching employees.</li>
                    ) : null}
                  </ul>
                ) : null}
              </div>
              {selectedLeaveEmployee ? (
                <p className="inline-hint">
                  Selected: {selectedLeaveEmployee.name} (<code>{selectedLeaveEmployee.id}</code>)
                </p>
              ) : null}
            </label>
            <label>
              Leave type
              <select value={leaveType} onChange={(event) => setLeaveType(event.target.value)}>
                {LEAVE_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From
              <input
                type="date"
                value={leaveStartDate}
                onChange={(event) => {
                  setLeaveStartDate(event.target.value)
                  setLeaveDaysOverride('')
                }}
                required
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={leaveEndDate}
                onChange={(event) => {
                  setLeaveEndDate(event.target.value)
                  setLeaveDaysOverride('')
                }}
                required
              />
            </label>
            <label>
              Leave days
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={leaveDaysOverride !== '' ? leaveDaysOverride : calculatedLeaveDays}
                onChange={(event) => setLeaveDaysOverride(event.target.value)}
                required
              />
            </label>
            <p className="inline-hint">
              Auto-calculated: {formatLeaveDays(calculatedLeaveDays)} working day(s) (excludes
              Sundays and public holidays). Adjust for half-days or partial leave.
            </p>
            <button type="submit">Record leave</button>
          </form>
        )}
        {leaveStatus ? <p className="inline-hint">{leaveStatus}</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type</th>
                <th>From</th>
                <th>To</th>
                <th>Days</th>
                {!readOnly ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {recentLeaveRecords.map((record) => {
                const employee = employees.find((item) => item.id === record.employeeId)
                return (
                  <tr key={record.id}>
                    <td>{employee?.name ?? record.employeeId}</td>
                    <td>{getLeaveTypeLabel(record.leaveType)}</td>
                    <td>{formatDisplayDate(record.startDate)}</td>
                    <td>{formatDisplayDate(record.endDate)}</td>
                    <td>{formatLeaveDays(record.days)}</td>
                    {!readOnly ? (
                      <td>
                        <button type="button" onClick={() => onRemoveLeaveRecord(record.id)}>
                          Remove
                        </button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
              {recentLeaveRecords.length === 0 && (
                <tr>
                  <td colSpan={readOnly ? 5 : 6}>No leave recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Record under/overtime"
        isOpen={showOverUnderTime}
        onToggle={() => setShowOverUnderTime((prev) => !prev)}
      >
        <p className="inline-hint">
          Record fractional days as undertime and extra hours as overtime. These hours populate
          payroll automatically. Entries cannot be changed once the matching wages or salaries
          period has been approved.
        </p>
        <p className="inline-hint">
          Period summary ({isDayMode ? formatDisplayDate(selectedDay) : `${formatDisplayDate(periodFrom)} – ${formatDisplayDate(periodTo)}`}
          ): overtime <strong>{formatHours(periodOverUnderTimeSummary.overtime)}</strong> hrs,
          undertime <strong>{formatHours(periodOverUnderTimeSummary.undertime)}</strong> hrs
          {registerFilterMode === 'contract-term'
            ? ' (register uses each employee’s contract window; this total uses the From/To dates above).'
            : '.'}
        </p>
        {readOnly ? (
          <p className="inline-hint">Director view: under/overtime cannot be recorded or changed.</p>
        ) : (
          <form className="form-grid" onSubmit={handleRecordOverUnderTime}>
            <label className="employee-search-field employee-picker-field">
              Employee
              <div className="employee-picker">
                <input
                  type="search"
                  value={outEmployeeSearch}
                  onChange={(event) => handleOutEmployeeSearchChange(event.target.value)}
                  onFocus={() => setOutEmployeePickerOpen(true)}
                  onBlur={() => {
                    window.setTimeout(() => setOutEmployeePickerOpen(false), 150)
                  }}
                  placeholder="Search by name, work no, phone, email, or role"
                  autoComplete="off"
                  required={!outEmployeeId}
                />
                {outEmployeePickerOpen && outEmployeeSearchQuery ? (
                  <ul className="employee-picker-results" role="listbox">
                    {outEmployeeSearchResults.map((employee) => (
                      <li key={employee.id}>
                        <button
                          type="button"
                          role="option"
                          className="employee-picker-option"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => selectOutEmployee(employee)}
                        >
                          <span>{employee.name}</span>
                          <code>{employee.id}</code>
                        </button>
                      </li>
                    ))}
                    {outEmployeeSearchResults.length === 0 ? (
                      <li className="employee-picker-empty">No matching employees.</li>
                    ) : null}
                  </ul>
                ) : null}
              </div>
              {selectedOutEmployee ? (
                <p className="inline-hint">
                  Selected: {selectedOutEmployee.name} (<code>{selectedOutEmployee.id}</code>)
                </p>
              ) : null}
            </label>
            <label>
              Type
              <select
                value={outAdjustmentType}
                onChange={(event) => setOutAdjustmentType(event.target.value)}
              >
                {OVER_UNDER_TIME_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hours
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={outHours}
                onChange={(event) => setOutHours(event.target.value)}
                required
              />
            </label>
            <label>
              Date
              <input
                type="date"
                value={outDate}
                onChange={(event) => setOutDate(event.target.value)}
                required
              />
            </label>
            <button type="submit">{outEditingId ? 'Update entry' : 'Record under/overtime'}</button>
            {outEditingId ? (
              <button type="button" onClick={resetOverUnderTimeForm}>
                Cancel edit
              </button>
            ) : null}
          </form>
        )}
        {outStatus ? <p className="inline-hint">{outStatus}</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type</th>
                <th>Date</th>
                <th>Hours</th>
                {!readOnly ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {recentOverUnderTimeRecords.map((record) => {
                const employee = employees.find((item) => item.id === record.employeeId)
                const locked = isOverUnderTimeRecordLocked(record, employee, payrollApprovals)
                return (
                  <tr key={record.id}>
                    <td>{employee?.name ?? record.employeeId}</td>
                    <td>{getOverUnderTimeTypeLabel(record.adjustmentType)}</td>
                    <td>{formatDisplayDate(record.date)}</td>
                    <td>{formatHours(record.hours)}</td>
                    {!readOnly ? (
                      <td>
                        <button
                          type="button"
                          disabled={locked}
                          title={
                            locked
                              ? getOverUnderTimeLockMessage(record, employee, payrollApprovals)
                              : 'Edit entry'
                          }
                          onClick={() => beginEditOverUnderTime(record)}
                        >
                          Edit
                        </button>{' '}
                        <button
                          type="button"
                          disabled={locked}
                          title={
                            locked
                              ? getOverUnderTimeLockMessage(record, employee, payrollApprovals)
                              : 'Remove entry'
                          }
                          onClick={() => handleRemoveOverUnderTime(record)}
                        >
                          Remove
                        </button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
              {recentOverUnderTimeRecords.length === 0 && (
                <tr>
                  <td colSpan={readOnly ? 4 : 5}>No under/overtime recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Public holidays"
        isOpen={showPublicHolidays}
        onToggle={() => setShowPublicHolidays((prev) => !prev)}
      >
        <p className="inline-hint">
          Assign Kenyan public holidays manually. These dates are excluded when calculating leave days
          and contract working days remaining.
        </p>
        {readOnly ? (
          <p className="inline-hint">Director view: public holidays cannot be changed.</p>
        ) : (
          <form className="form-grid" onSubmit={handleAddHoliday}>
            <label>
              Date
              <input
                type="date"
                value={holidayDate}
                onChange={(event) => setHolidayDate(event.target.value)}
                required
              />
            </label>
            <label>
              Holiday name
              <input
                type="text"
                value={holidayName}
                onChange={(event) => setHolidayName(event.target.value)}
                placeholder="e.g. Madaraka Day"
                required
              />
            </label>
            <button type="submit">Add public holiday</button>
          </form>
        )}
        {holidayStatus ? <p className="inline-hint">{holidayStatus}</p> : null}
        <div className="form-grid">
          <label>
            Calendar year
            <input
              type="number"
              min="2000"
              max="2100"
              value={holidayYear}
              onChange={(event) => setHolidayYear(event.target.value)}
            />
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>Holiday</th>
                {!readOnly ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {holidaysForYear.map((holiday) => {
                const dayName = new Date(`${holiday.date}T12:00:00`).toLocaleDateString('en-GB', {
                  weekday: 'long',
                })
                return (
                  <tr key={holiday.id}>
                    <td>{formatDisplayDate(holiday.date)}</td>
                    <td>{dayName}</td>
                    <td>{holiday.name}</td>
                    {!readOnly ? (
                      <td>
                        <button type="button" onClick={() => onRemovePublicHoliday(holiday.id)}>
                          Remove
                        </button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
              {holidaysForYear.length === 0 && (
                <tr>
                  <td colSpan={readOnly ? 3 : 4}>No public holidays recorded for {holidayYear}.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}
