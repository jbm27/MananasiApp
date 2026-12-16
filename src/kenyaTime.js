export const KENYA_TIMEZONE = 'Africa/Nairobi'

export function formatKenyaDateTime(value) {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '—'
  }
  return date.toLocaleString('en-KE', {
    timeZone: KENYA_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

export function formatKenyaTime(value) {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '—'
  }
  return date.toLocaleTimeString('en-KE', {
    timeZone: KENYA_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

export function toKenyaDateString(value) {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toLocaleDateString('en-CA', { timeZone: KENYA_TIMEZONE })
}

/** Shift a YYYY-MM-DD calendar date by whole days without timezone drift. */
export function addCalendarDays(isoDate, days) {
  const [year, month, day] = String(isoDate ?? '')
    .split('-')
    .map(Number)
  if (![year, month, day].every((part) => Number.isFinite(part))) {
    return ''
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + Number(days || 0))
  const nextYear = date.getUTCFullYear()
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, '0')
  const nextDay = String(date.getUTCDate()).padStart(2, '0')
  return `${nextYear}-${nextMonth}-${nextDay}`
}

/** Inclusive default filter window ending today in Kenya time (e.g. 7 → today and prior 6 days). */
export function defaultDateFilterRange(dayCount = 7, now = new Date()) {
  const days = Math.max(1, Number(dayCount) || 1)
  const to = toKenyaDateString(now)
  const from = addCalendarDays(to, -(days - 1))
  return { from, to }
}
