/** Collections stored as arrays of objects with stable `id` fields. */
export const MERGE_BY_ID_KEYS = [
  'employees',
  'customers',
  'suppliers',
  'invoiceDocuments',
  'purchaseOrders',
  'purchaseOrderAuditLog',
  'records',
  'haulageTrips',
  'fuelEntries',
  'maintenanceEntries',
  'decorticationAssignments',
  'decorticationRecords',
  'dryingAssignments',
  'dryingRecords',
  'balingAssignments',
  'brushingStockMovements',
  'brushingDailyRecords',
  'purificationRuns',
  'purificationReceipts',
  'cuttingRecords',
  'cardingShifts',
  'stockCreations',
  'stockDeletions',
  'balingRecords',
  'silageRecords',
  'invoiceStockIssues',
  'leaveRecords',
  'overUnderTimeRecords',
  'publicHolidays',
  'customEmployeeRoles',
  'signInAccounts',
]

/** Object maps merged by shallow key-union (incoming overwrites). */
export const MERGE_OBJECT_KEYS = [
  'mileageByDate',
  'pagePermissionOverrides',
  'dataEntryPermissionOverrides',
  'poApprovalLimits',
  'payrollAdjustments',
  'salaryPayrollAdjustments',
  'payrollApprovals',
  'compensationRules',
  'deletedEntityIds',
]

function recordKey(item) {
  const id = item?.id
  return id == null ? null : String(id)
}

function storedRoleHistory(employee) {
  return Array.isArray(employee?.roleHistory) ? employee.roleHistory : []
}

function roleHistoryStamp(employee) {
  let stamp = null
  for (const entry of storedRoleHistory(employee)) {
    if (!entry?.updatedAt) {
      continue
    }
    const value = String(entry.updatedAt)
    if (!stamp || value > stamp) {
      stamp = value
    }
  }
  return stamp
}

/**
 * A stale open tab sends the employee list it loaded earlier. Keep a role that was
 * saved later than that copy. An intentional change writes a newer roleHistory stamp.
 */
export function mergeEmployeeRecords(currentItem, incomingItem) {
  const current = currentItem ?? {}
  const incoming = incomingItem ?? {}
  const merged = { ...current, ...incoming }
  const currentStamp = roleHistoryStamp(current)
  const incomingStamp = roleHistoryStamp(incoming)
  const keepCurrentRole = Boolean(currentStamp) && (!incomingStamp || incomingStamp < currentStamp)
  if (keepCurrentRole) {
    merged.role = current.role
    merged.roleHistory = current.roleHistory
    if ('position' in current) {
      merged.position = current.position
    }
  }
  return merged
}

/**
 * Union merge by id: keep every record present on either side.
 * Incoming wins when the same id exists on both (updates).
 * Missing incoming array keeps current. Empty incoming keeps current if current has data
 * (guards against blank client snapshots wiping the DB).
 */
export function mergeRecordsById(
  currentItems,
  incomingItems,
  getKey = recordKey,
  mergeItems = (_currentItem, incomingItem) => incomingItem,
) {
  const current = Array.isArray(currentItems) ? currentItems : []
  const incoming = Array.isArray(incomingItems) ? incomingItems : null

  if (incoming === null) {
    return current
  }
  if (incoming.length === 0) {
    return current.length > 0 ? current : incoming
  }

  const merged = new Map()
  for (const item of current) {
    const key = getKey(item)
    if (key != null) {
      merged.set(key, item)
    }
  }
  for (const item of incoming) {
    const key = getKey(item)
    if (key != null) {
      if (merged.has(key)) {
        merged.set(key, mergeItems(merged.get(key), item))
      } else {
        merged.set(key, item)
      }
    }
  }
  return Array.from(merged.values())
}

function mergeObjects(currentValue, incomingValue) {
  const current =
    currentValue && typeof currentValue === 'object' && !Array.isArray(currentValue)
      ? currentValue
      : {}
  if (!incomingValue || typeof incomingValue !== 'object' || Array.isArray(incomingValue)) {
    return currentValue === undefined ? current : currentValue
  }
  return { ...current, ...incomingValue }
}

function mergeDeletedEntityIds(currentValue, incomingValue) {
  const current =
    currentValue && typeof currentValue === 'object' && !Array.isArray(currentValue)
      ? currentValue
      : {}
  const incoming =
    incomingValue && typeof incomingValue === 'object' && !Array.isArray(incomingValue)
      ? incomingValue
      : {}
  const merged = { ...current, ...incoming }
  const keys = new Set([...Object.keys(current), ...Object.keys(incoming)])
  for (const key of keys) {
    const currentIds = Array.isArray(current[key]) ? current[key].map(String) : []
    const incomingIds = Array.isArray(incoming[key]) ? incoming[key].map(String) : []
    if (currentIds.length === 0 && incomingIds.length === 0) {
      continue
    }
    merged[key] = Array.from(new Set([...currentIds, ...incomingIds]))
  }
  return merged
}

function collectDeletedEntityIds(merged) {
  const deleted =
    merged.deletedEntityIds && typeof merged.deletedEntityIds === 'object'
      ? { ...merged.deletedEntityIds }
      : {}

  const audit = Array.isArray(merged.purchaseOrderAuditLog) ? merged.purchaseOrderAuditLog : []
  const deletedPoIds = new Set(Array.isArray(deleted.purchaseOrders) ? deleted.purchaseOrders : [])
  for (const entry of audit) {
    if (entry?.action === 'deleted' && entry.poId != null) {
      deletedPoIds.add(String(entry.poId))
    }
  }
  if (deletedPoIds.size > 0) {
    deleted.purchaseOrders = Array.from(deletedPoIds)
  }
  return deleted
}

function applyDeletedEntityIds(merged, deletedEntityIds) {
  const next = { ...merged, deletedEntityIds }
  for (const [collectionKey, ids] of Object.entries(deletedEntityIds ?? {})) {
    if (!Array.isArray(next[collectionKey]) || !Array.isArray(ids) || ids.length === 0) {
      continue
    }
    const remove = new Set(ids.map(String))
    next[collectionKey] = next[collectionKey].filter((item) => !remove.has(String(item?.id)))
  }
  return next
}

/** Strip tombstoned entities before returning state to clients. */
export function sanitizeAppStateForRead(data) {
  if (!data || typeof data !== 'object') {
    return data
  }
  const deletedEntityIds = collectDeletedEntityIds(data)
  return applyDeletedEntityIds(data, deletedEntityIds)
}

/** Prevent stale or partial client saves from wiping stored business data. */
export function mergeIncomingAppState(currentData, incomingData) {
  const current = currentData && typeof currentData === 'object' ? currentData : {}
  const incoming = incomingData && typeof incomingData === 'object' ? incomingData : {}
  const mergedDeletedEntityIds = mergeDeletedEntityIds(current.deletedEntityIds, incoming.deletedEntityIds)
  const merged = { ...current, ...incoming, deletedEntityIds: mergedDeletedEntityIds }

  for (const key of MERGE_BY_ID_KEYS) {
    if (key === 'records') {
      merged[key] = mergeRecordsById(
        current[key],
        incoming[key],
        recordKey,
        (currentItem, incomingItem) => ({ ...(currentItem ?? {}), ...(incomingItem ?? {}) }),
      )
    } else if (key === 'employees') {
      merged[key] = mergeRecordsById(current[key], incoming[key], recordKey, mergeEmployeeRecords)
    } else {
      merged[key] = mergeRecordsById(current[key], incoming[key])
    }
  }

  for (const key of MERGE_OBJECT_KEYS) {
    if (key === 'deletedEntityIds') {
      continue
    }
    if (key in incoming || key in current) {
      merged[key] = mergeObjects(current[key], incoming[key])
    }
  }

  if (typeof merged.activeBatchNumber !== 'string' && typeof current.activeBatchNumber === 'string') {
    merged.activeBatchNumber = current.activeBatchNumber
  }

  const deletedEntityIds = collectDeletedEntityIds(merged)
  return applyDeletedEntityIds(merged, deletedEntityIds)
}
