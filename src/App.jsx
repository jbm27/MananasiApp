import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { jsPDF } from 'jspdf'
import './App.css'
import AttendancePage from './AttendancePage.jsx'
import PayrollPage from './PayrollPage.jsx'
import ProcurementPage from './ProcurementPage.jsx'
import {
  allItemsReceived,
  buildPoItemsFromInput,
  buildPurchaseOrderDeletionAudit,
  canDeletePurchaseOrder,
  canEmployeeAuthorizePo,
  canEmployeeReceivePoItem,
  isPurchaseOrderEditable,
  migratePurchaseOrder,
  nextPurchaseOrderNumber,
  nextSupplierId,
} from './procurement.js'
import {
  canApprovePayroll,
  createPayrollApproval,
  isPayrollSectionApproved,
} from './payroll.js'
import { defaultDateFilterRange, formatKenyaDateTime, toKenyaDateString } from './kenyaTime.js'
import { drawMananasiCompanyHeader, drawPdfField as drawInvoicePdfField, PDF_PAGE_FORMAT } from './documentPdfHeader.js'
import { drawMananasiStamp, isFinalizedCommercialDocument } from './documentPdfStamp.js'
import {
  buildPackingListFromInvoice,
  buildPackingListInput,
  canConvertInvoiceToPackingList,
  canEditPackingList,
  canFinalizePackingList,
  computePackingListTotals,
  findPackingListForInvoice,
  getCommercialDocumentStatusLabel,
  getCommercialDocumentTypeLabel,
  mapPackingListItemsToFormLines,
  packingListLineIsCustom,
  validatePackingListItems,
  withRepairedInvoicePackingListLinks,
} from './packingList.js'
import { printPackingListPdf } from './packingListPdf.js'
import {
  buildLeaveRecord,
  formatLeaveDays,
  getAnnualLeaveEntitlement,
  isPermanentContractEnd,
  nextLeaveRecordId,
  nextPublicHolidayId,
} from './leave.js'
import {
  buildOverUnderTimeRecord,
  nextOverUnderTimeRecordId,
} from './overUnderTime.js'
import logoStandard from '../LogoStandard.png'
import { mananasiStaffEmployees } from './mananasiStaffEmployees.js'
import {
  calculateHarvestWage,
  getContractTypeLabel,
  getEmployeeDailyWageKes,
  getSeasonalGradeLabel,
  appendEmployeeRoleHistory,
  formatEmployeeRoleOptionLabel,
  isWageContractEmployee,
  DAILY_WAGE_RATE_KEYS,
  normalizeDailyWageRates,
  createDefaultDailyWageRates,
  getDailyWageRatesFromCompensation,
} from './employeePay.js'
import {
  CONTRACT_TYPE_OPTIONS,
  SEASONAL_GRADE_OPTIONS,
  compareEmployeesByName,
  createBlankEmployeeTemplate,
  formatEmployeeFieldValue,
  mergeEmployeesWithSeed,
  nextDirectorWorkNumber,
  nextEmployeeWorkNumber,
  parseEmployeeProfileFromForm,
} from './employeeFields.js'
import {
  buildEmployeeIdMapFromNameMatch,
  remapEmployeeIdsInAppState,
} from './employeeIdMigration.js'
import { buildEmployeeIdMap } from './employeeWorkNumberAssignments.js'
import { sanitizePersistedAppState } from './appStateSanitize.js'
import {
  buildBaleCode,
  buildBaleSeriesCode,
  buildStockCode,
  canonicalizeFibreStockCode,
  getMachineFromStockCode,
} from './stockCodes.js'
import {
  applyInvoiceFinalizeStockReduction,
  restoreInvoiceFinalizeStock,
  buildStockMovements,
  computeAbsoluteStockCatalog,
  computeLooseStockMap,
  createEmptyStockAllocation,
  filterStockOptionsForProduct,
  findStockOption,
  normalizeItemStockAllocations,
  productRequiresStock,
  STOCK_DASHBOARD_CATEGORIES,
  summarizeStockDashboard,
  sumStockAllocationKg,
  validateInvoiceStockLines,
} from './invoiceStock.js'
import {
  findDuplicateDecorticationShift,
  formatDecorticationShiftConflictMessage,
} from './decortication.js'
import PurificationPage from './PurificationPage.jsx'
import CardingPage from './CardingPage.jsx'
import {
  balancesByStockCode,
  cardingLineStockDeltas,
  cuttingStockDeltas,
  describeCardedSaleShortfall,
  describeStockShortfall,
  summarizeCardedDashboard,
  summarizeCutDashboard,
  summarizeFibreSentForDrying,
  findCardingShiftConflict,
  findPurificationRunConflict,
  isBaleHeldInStock,
  isUbrLooseStockCode,
  isTraditionalBaleSource,
  nextPurificationRunNumber,
  normalizeCardingLine,
  normalizeCardingShiftIdentity,
  normalizeCuttingRecord,
  normalizePurificationProduction,
  normalizePurificationReceipt,
  selectBalesToBreak,
  parseShiftNumber,
  purificationStockDeltas,
} from './fibreFinishing.js'
import { mergeOpeningStockRecords } from './openingStockSeed.js'
import {
  BALED_STOCK_GRADES,
  LOOSE_STOCK_GRADES,
  buildCreatedBalingRecords,
  buildCreatedSilageRecords,
  describeLooseStockCreateEffect,
  looseOnHandKg,
  normalizeStockCreation,
  projectLooseOnHandAfterCreate,
} from './stockCreation.js'
import {
  isLooseFibreStockCode,
  normalizeLooseStockDeletion,
} from './stockDeletions.js'
import {
  SILAGE_DRY_MATTER_OPTIONS,
  buildSilageBagCode,
  buildSilageSeriesCode,
  getSilageBagSerialFromCode,
  getSilageBagSeriesCode,
  getSilageDryMatterFromBagCode,
  getSilageRecordSerial,
  migrateLegacySilageBagCode,
  normalizeSilageDryMatterPercent,
} from './silageCodes.js'
import {
  describeLabelRangeStatus,
  describeStockDeleteConfirm,
  matchBaleLabelRange,
  matchSilageLabelRange,
  planStockLineDelete,
} from './stockLineDelete.js'
import {
  annotateBaleRecords,
  annotateSilageRecords,
  formatSerialRanges,
  heldSerials,
  nextBaleSerial,
  nextSilageSerial,
  resolveSerialRangeInput,
  serialInputIsPrefix,
  snapToHeldSerial,
} from './stockSerials.js'

import AppNav from './AppNav.jsx'
import { labelForPath } from './appNavigation.js'
import { usePageSection, useSectionFrame } from './pageSection.js'
import { PageSectionProvider } from './pageSection.jsx'
import { useBackendSync } from './hooks/useBackendSync.js'
import {
  changeLeadershipPassword,
  createSignInAccount,
  fetchAppState,
  fetchLeadershipAccounts,
  leadershipLogin,
  postAttendanceEvent,
  removeSignInAccount,
  setLeadershipPassword,
} from './api/client.js'

const activityModules = [
  {
    id: 'harvesting',
    name: 'Harvesting',
    summary: 'Track leaf collection volumes, field teams, and daily totals.',
  },
  {
    id: 'haulage',
    name: 'Haulage',
    summary: 'Plan trucks, routes, and delivery confirmation to factory.',
  },
  {
    id: 'decortication',
    name: 'Decortication',
    summary: 'Capture machine throughput, extracted fibre, and downtime.',
  },
  {
    id: 'drying',
    name: 'Drying',
    summary: 'Record batches on drying racks and moisture checks.',
  },
  {
    id: 'brushing',
    name: 'Brushing',
    summary: 'Log brushing runs, quality notes, and impurity removal.',
  },
  {
    id: 'purification',
    name: 'Purification',
    summary: 'Degum unbrushed fibre in reactor runs and stock purified fibre.',
  },
  {
    id: 'carding',
    name: 'Cutting and carding',
    summary: 'Cut and card purified fibre by shift and fibre length.',
  },
  {
    id: 'baling',
    name: 'Baling',
    summary: 'Create bale records, weights, lot IDs, and export readiness.',
  },
  {
    id: 'silage-production',
    name: 'Silage Production',
    summary: 'Track decortication residue processing and bagging output.',
  },
  {
    id: 'invoicing',
    name: 'Invoicing',
    summary: 'Create proforma invoices and convert confirmed deals into invoices.',
  },
  {
    id: 'worker-transport',
    name: 'Worker Transport',
    summary: 'Manage staff pickup routes, vehicle allocation, and trip logs.',
  },
]

const PAGE_PERMISSIONS_STORAGE_KEY = 'mananasiPagePermissions'
const DATA_ENTRY_PERMISSIONS_STORAGE_KEY = 'mananasiDataEntryPermissions'

const PAGE_ACCESS_IDS = [
  'dashboard',
  'employees',
  'attendance',
  'customers',
  'stock',
  'harvesting',
  'haulage',
  'worker-transport',
  'decortication',
  'drying',
  'brushing',
  'purification',
  'carding',
  'baling',
  'silage-production',
  'invoicing',
  'procurement',
  'payroll',
]

const PAGE_ACCESS_LABELS = {
  dashboard: 'Dashboard',
  employees: 'Employee records',
  attendance: 'Attendance',
  customers: 'Customers',
  stock: 'Stock',
  harvesting: 'Harvesting',
  haulage: 'Haulage',
  'worker-transport': 'Worker transport',
  decortication: 'Decortication',
  drying: 'Drying',
  brushing: 'Brushing',
  purification: 'Purification',
  carding: 'Cutting and carding',
  baling: 'Baling',
  'silage-production': 'Silage production',
  invoicing: 'Invoicing',
  procurement: 'Procurement',
  payroll: 'Payroll',
}

const DATA_ENTRY_PERMISSION_IDS = [
  'harvesting-entry',
  'harvesting-batch',
  'harvesting-compensation',
  'haulage-trip',
  'haulage-mileage',
  'decortication-entry',
  'drying-entry',
  'brushing-entry',
  'purification-entry',
  'carding-entry',
  'baling-entry',
  'silage-entry',
  'stock-create',
  'stock-delete',
  'invoice-edit-finalized',
  'employee-role-seasonal',
  'employee-role-all',
  'employee-wage-rates',
  'employee-add',
  'employee-sign-in',
  'employee-edit',
  'procurement-entry',
  'procurement-approval-limits',
  'attendance-clock',
]

const DATA_ENTRY_PERMISSION_LABELS = {
  'harvesting-entry': 'Harvesting weight entry',
  'harvesting-batch': 'Change active harvesting batch number',
  'harvesting-compensation': 'Harvesting incentive rule',
  'haulage-trip': 'Haulage trip creation',
  'haulage-mileage': 'Haulage mileage, fuel, and maintenance',
  'decortication-entry': 'Decortication shift and production entry',
  'drying-entry': 'Drying entries',
  'brushing-entry': 'Brushing stock and outputs entry',
  'purification-entry': 'Purification run entry',
  'carding-entry': 'Cutting and carding entry',
  'baling-entry': 'Baling creation',
  'silage-entry': 'Silage bag creation',
  'stock-create': 'Create stock',
  'stock-delete': 'Delete stock records',
  'invoice-edit-finalized': 'Edit finalized invoices',
  'employee-role-seasonal': 'Edit roles for seasonal and supplementary employees',
  'employee-role-all': 'Edit roles for all employees (including permanent)',
  'employee-wage-rates': 'Edit daily wage rate settings',
  'employee-add': 'Add new employees',
  'employee-sign-in': 'Create sign-in accounts',
  'employee-edit': 'Edit employee personal and employment details',
  'procurement-entry': 'Create and manage purchase orders and suppliers',
  'procurement-approval-limits': 'Set purchase order approval limits for sign-in employees',
  'attendance-clock': 'Clock employees in and out',
}

/** Policy defaults from organisation roles; James (0014) receives these separately. */
const RESTRICTED_DATA_ENTRY_PERMISSIONS = ['stock-create', 'stock-delete', 'invoice-edit-finalized']
const DEFAULT_EXCLUSIVE_DATA_ENTRY_PERMISSIONS_BY_EMPLOYEE_ID = {
  '0014': ['stock-delete', 'invoice-edit-finalized'],
  '0001': ['employee-edit'],
  // Joseph Odhiambo Abong records purification and carding and clocks the floor team.
  // His role stays decortication supervisor on a regular salary.
  '0015': ['purification-entry', 'carding-entry', 'attendance-clock'],
}
const DEFAULT_PAGE_ACCESS_BY_EMPLOYEE_ID = {
  '0001': ['dashboard', 'employees', 'attendance', 'payroll'],
  '0008': ['dashboard', 'employees', 'attendance', 'invoicing', 'customers', 'procurement', 'stock', 'payroll'],
  '0013': ['dashboard', 'stock'],
  '0014': [...PAGE_ACCESS_IDS],
  '0002': [
    'dashboard',
    'stock',
    'decortication',
    'silage-production',
    'brushing',
    'purification',
    'carding',
    'baling',
    'drying',
  ],
  '0003': [
    'dashboard',
    'stock',
    'decortication',
    'silage-production',
    'brushing',
    'purification',
    'carding',
    'baling',
    'drying',
  ],
  '0007': ['dashboard', 'harvesting', 'haulage', 'worker-transport'],
  '0012': ['dashboard', 'harvesting'],
  '0015': ['dashboard', 'purification', 'carding'],
}

function readPagePermissionOverrides() {
  if (typeof localStorage === 'undefined') {
    return {}
  }
  try {
    const raw = localStorage.getItem(PAGE_PERMISSIONS_STORAGE_KEY)
    if (!raw) {
      return {}
    }
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed
    }
    return {}
  } catch {
    return {}
  }
}

function writePagePermissionOverrides(overrides) {
  if (typeof localStorage === 'undefined') {
    return
  }
  try {
    localStorage.setItem(PAGE_PERMISSIONS_STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // ignore quota / privacy errors
  }
}

function readDataEntryPermissionOverrides() {
  if (typeof localStorage === 'undefined') {
    return {}
  }
  try {
    const raw = localStorage.getItem(DATA_ENTRY_PERMISSIONS_STORAGE_KEY)
    if (!raw) {
      return {}
    }
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed
    }
    return {}
  } catch {
    return {}
  }
}

function writeDataEntryPermissionOverrides(overrides) {
  if (typeof localStorage === 'undefined') {
    return
  }
  try {
    localStorage.setItem(DATA_ENTRY_PERMISSIONS_STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // ignore quota / privacy errors
  }
}

function getDataEntryPermissionSyncKey(employeeId, overrides, employees) {
  const override = overrides[employeeId]
  if (Array.isArray(override)) {
    return `override:${override.slice().sort().join(',')}`
  }
  const employee = employees.find((item) => item.id === employeeId)
  return `role:${employee?.role ?? ''}`
}

function getPagePermissionSyncKey(employeeId, overrides, employees) {
  const override = overrides[employeeId]
  if (Array.isArray(override)) {
    return `override:${override.slice().sort().join(',')}`
  }
  const employee = employees.find((item) => item.id === employeeId)
  if (employee?.role === 'admin') {
    return 'role:admin'
  }
  const defaults = DEFAULT_PAGE_ACCESS_BY_EMPLOYEE_ID[employeeId]
  if (defaults) {
    return `defaults:${defaults.slice().sort().join(',')}`
  }
  return 'role:default-dashboard'
}

function pathnameToRequiredPageId(pathname) {
  const path = pathname || ''
  if (path === '/' || path === '') {
    return null
  }
  if (path.startsWith('/attendance')) {
    return 'attendance'
  }
  if (path.startsWith('/employees')) {
    return 'employees'
  }
  if (path.startsWith('/customers')) {
    return 'customers'
  }
  if (path.startsWith('/stock')) {
    return 'stock'
  }
  if (path.startsWith('/activities/harvesting')) {
    return 'harvesting'
  }
  if (path.startsWith('/activities/haulage')) {
    return 'haulage'
  }
  if (path.startsWith('/activities/worker-transport')) {
    return 'worker-transport'
  }
  if (path.startsWith('/activities/decortication')) {
    return 'decortication'
  }
  if (path.startsWith('/activities/drying')) {
    return 'drying'
  }
  if (path.startsWith('/activities/brushing')) {
    return 'brushing'
  }
  if (path.startsWith('/activities/purification')) {
    return 'purification'
  }
  if (path.startsWith('/activities/carding')) {
    return 'carding'
  }
  if (path.startsWith('/activities/baling')) {
    return 'baling'
  }
  if (path.startsWith('/activities/silage-production')) {
    return 'silage-production'
  }
  if (path.startsWith('/activities/invoicing')) {
    return 'invoicing'
  }
  if (path.startsWith('/procurement')) {
    return 'procurement'
  }
  if (path.startsWith('/payroll')) {
    return 'payroll'
  }
  if (path.startsWith('/activities/')) {
    return null
  }
  return null
}

function getBasePageListForEditor(employeeId, overrides, employees) {
  const employee = employees.find((item) => item.id === employeeId)
  if (employee?.role === 'admin' || employee?.role === 'director') {
    return [...PAGE_ACCESS_IDS]
  }
  const override = overrides[employeeId]
  if (Array.isArray(override)) {
    return [...override]
  }
  if (DEFAULT_PAGE_ACCESS_BY_EMPLOYEE_ID[employeeId]) {
    return [...DEFAULT_PAGE_ACCESS_BY_EMPLOYEE_ID[employeeId]]
  }
  return ['dashboard']
}

function getEffectivePagePermissions(employeeId, overrides, employees) {
  const employee = employees.find((item) => item.id === employeeId)
  if (employee?.role === 'admin' || employee?.role === 'director') {
    return new Set(PAGE_ACCESS_IDS)
  }
  const base = getBasePageListForEditor(employeeId, overrides, employees)
  const set = new Set(base)
  set.add('dashboard')
  return set
}

function getDefaultDataEntryPermissionsForRole(role) {
  if (role === 'admin') {
    return DATA_ENTRY_PERMISSION_IDS.filter((permissionId) => permissionId !== 'stock-create')
  }
  if (role === 'director') {
    return []
  }
  if (role === 'harvesting-manager') {
    return [
      'harvesting-entry',
      'harvesting-batch',
      'haulage-mileage',
      'employee-role-all',
      'employee-edit',
    ]
  }
  if (role === 'harvesting-supervisor') {
    return ['harvesting-entry']
  }
  if (role === 'truck-driver') {
    return ['haulage-trip']
  }
  if (role === 'production-manager') {
    return [
      'decortication-entry',
      'drying-entry',
      'brushing-entry',
      'purification-entry',
      'carding-entry',
      'baling-entry',
      'silage-entry',
    ]
  }
  if (role === 'decortication-supervisor') {
    return ['decortication-entry']
  }
  if (role === 'dryer') {
    return ['drying-entry']
  }
  if (role === 'brushing-supervisor') {
    return ['brushing-entry']
  }
  if (role === 'reactor-supervisor') {
    return ['purification-entry']
  }
  if (role === 'carding-supervisor') {
    return ['carding-entry']
  }
  if (role === 'baling-supervisor') {
    return ['baling-entry']
  }
  if (role === 'silage-supervisor') {
    return ['silage-entry']
  }
  if (role === 'inactive') {
    return []
  }
  return []
}

function getBaseDataEntryPermissionsForEditor(employeeId, overrides, employees) {
  const employee = employees.find((item) => item.id === employeeId)
  if (!employee) {
    return []
  }
  const override = overrides[employeeId]
  if (Array.isArray(override)) {
    return override.filter((id) => DATA_ENTRY_PERMISSION_IDS.includes(id))
  }
  return getDefaultDataEntryPermissionsForRole(employee.role)
}

function getEffectiveDataEntryPermissions(employeeId, overrides, employees) {
  const employee = employees.find((item) => item.id === employeeId)
  if (!employee) {
    return new Set()
  }
  const override = overrides?.[employeeId]
  const grantedStockCreate =
    Array.isArray(override) && override.includes('stock-create')
  if (employee.role === 'director') {
    return grantedStockCreate ? new Set(['stock-create']) : new Set()
  }
  const permissions =
    employee.role === 'admin'
      ? new Set(
          DATA_ENTRY_PERMISSION_IDS.filter(
            (permissionId) => !RESTRICTED_DATA_ENTRY_PERMISSIONS.includes(permissionId),
          ),
        )
      : new Set(getBaseDataEntryPermissionsForEditor(employeeId, overrides, employees))
  if (employee.role === 'admin' && grantedStockCreate) {
    permissions.add('stock-create')
  }
  for (const permissionId of DEFAULT_EXCLUSIVE_DATA_ENTRY_PERMISSIONS_BY_EMPLOYEE_ID[employeeId] ??
    []) {
    if (DATA_ENTRY_PERMISSION_IDS.includes(permissionId)) {
      permissions.add(permissionId)
    }
  }
  return permissions
}

function canCreateStock(currentUser, overrides, employees) {
  if (!currentUser || !canMutateAppData(currentUser)) {
    return false
  }
  return getEffectiveDataEntryPermissions(currentUser.id, overrides, employees).has('stock-create')
}

function canDeleteStock(currentUser, overrides, employees) {
  if (!currentUser || !canMutateAppData(currentUser)) {
    return false
  }
  return getEffectiveDataEntryPermissions(currentUser.id, overrides, employees).has('stock-delete')
}

function canEditFinalizedInvoice(currentUser, overrides, employees) {
  if (!currentUser || !canMutateAppData(currentUser)) {
    return false
  }
  return getEffectiveDataEntryPermissions(currentUser.id, overrides, employees).has(
    'invoice-edit-finalized',
  )
}

function getClockedInEmployeesWithDataEntryPermission(
  employees,
  clockedInIds,
  permissionId,
  overrides,
) {
  return employees
    .filter(
      (employee) =>
        clockedInIds.includes(employee.id) &&
        getEffectiveDataEntryPermissions(employee.id, overrides, employees).has(permissionId),
    )
    .sort(compareEmployeesByName)
}

function isSeasonalOrSupplementaryEmployee(employee) {
  return (
    employee?.contractType === 'seasonal' || employee?.contractType === 'supplementary'
  )
}

function canEditEmployeeRoleForEmployee(dataEntryPermissions, employee) {
  if (!employee || !dataEntryPermissions) {
    return false
  }
  if (dataEntryPermissions.has('employee-role-all')) {
    return true
  }
  if (
    dataEntryPermissions.has('employee-role-seasonal') &&
    isSeasonalOrSupplementaryEmployee(employee)
  ) {
    return true
  }
  return false
}

function formatDecorticationEfficiencyPercent(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—'
  }
  return `${Number(value).toFixed(2)}%`
}

function GatedRoutes({ allowedPages, children }) {
  const location = useLocation()
  const required = pathnameToRequiredPageId(location.pathname)
  if (required && !allowedPages.has(required)) {
    return <Navigate to="/" replace />
  }
  return children
}

const integrationDevice = {
  name: 'ZKTeco Horus E1-FP',
  fit: 'Primary biometric device planned for attendance with field GSM/4G connectivity.',
}

const defaultCompensationRules = {
  incentiveThresholdKg: 250,
  incentiveRateKesPerKg: 1,
  dailyWageRates: createDefaultDailyWageRates(),
}

function formatDisplayDate(isoDate) {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

function formatContractPeriod(employee) {
  const start = employee?.contractStartDate
  const permanent = isPermanentContractEnd(employee?.contractEndDate)
  if (permanent) {
    return start ? `${formatDisplayDate(start)} – Permanent` : 'Permanent'
  }
  if (start && employee?.contractEndDate) {
    return `${formatDisplayDate(start)} – ${formatDisplayDate(employee.contractEndDate)}`
  }
  return 'Not set'
}

const employeeRoleOptions = [
  { value: 'harvester', label: 'Harvester' },
  { value: 'general-staff', label: 'General / Office Staff' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'harvesting-supervisor', label: 'Harvesting Supervisor' },
  { value: 'harvesting-manager', label: 'Harvesting Manager' },
  { value: 'production-manager', label: 'Production Manager' },
  { value: 'decortication-supervisor', label: 'Decortication Supervisor' },
  { value: 'decorticator-operator', label: 'Decorticator Operator' },
  { value: 'truck-driver', label: 'Truck Driver' },
  { value: 'loader', label: 'Loader' },
  { value: 'dryer', label: 'Dryer' },
  { value: 'brushing-supervisor', label: 'Brushing Supervisor' },
  { value: 'brusher', label: 'Brusher' },
  { value: 'reactor-supervisor', label: 'Reactor Supervisor' },
  { value: 'reactor-operator', label: 'Reactor Operator' },
  { value: 'carding-supervisor', label: 'Carding Supervisor' },
  { value: 'carding-attendant', label: 'Carding Attendant' },
  { value: 'baling-supervisor', label: 'Baling Supervisor' },
  { value: 'baler', label: 'Baler' },
  { value: 'silage-supervisor', label: 'Silage Supervisor' },
  { value: 'silage-operator', label: 'Silage Operator' },
  { value: 'director', label: 'Director' },
  { value: 'admin', label: 'Admin' },
]

function roleSlug(label) {
  return String(label ?? '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

function listEmployeeRoleOptions(customRoles = []) {
  const seen = new Set(employeeRoleOptions.map((option) => option.value))
  const extras = []
  for (const role of customRoles ?? []) {
    const value = String(role?.value ?? role?.id ?? '').trim()
    const label = String(role?.label ?? '').trim()
    if (!value || !label || seen.has(value)) {
      continue
    }
    seen.add(value)
    extras.push({ value, label })
  }
  extras.sort((left, right) => left.label.localeCompare(right.label))
  return [...employeeRoleOptions, ...extras]
}

function getEmployeeRoleLabel(role, customRoles = []) {
  const match = listEmployeeRoleOptions(customRoles).find((item) => item.value === role)
  if (match) {
    return match.label
  }
  const text = String(role ?? '').trim()
  if (!text) {
    return 'Supervisor'
  }
  return text
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function getEmployeePermissionSummary(role) {
  if (role === 'admin') return 'Can manage employees and compensation settings'
  if (role === 'director') return 'Read-only access to all pages; cannot change operational data'
  if (role === 'general-staff') return 'Directory profile only; no operational modules'
  if (role === 'inactive') return 'No longer active; kept on file only with no app access'
  if (role === 'harvesting-manager') {
    return 'Can manage employees, active batch number, payroll profile fields, and harvest data entry'
  }
  if (role === 'production-manager') return 'Can assign production staff and capture decortication, purification, and carding metrics'
  if (role === 'decortication-supervisor') return 'Decortication machine supervision'
  if (role === 'decorticator-operator') return 'Decortication machine operations'
  if (role === 'truck-driver') return 'Can create haulage trips (must be clocked in)'
  if (role === 'loader') return 'Attendance and trip assignment only (no app entry)'
  if (role === 'dryer') return 'Can record drying bundle weights (must be clocked in)'
  if (role === 'brushing-supervisor') return 'Can issue/return UBR and capture brushing outputs'
  if (role === 'brusher') return 'Brushing line operations and attendance tracking'
  if (role === 'reactor-supervisor') return 'Can record reactor runs, fibre masses, and water use'
  if (role === 'reactor-operator') return 'Reactor operations and attendance tracking'
  if (role === 'carding-supervisor') return 'Can cut purified fibre and record carding shifts, discarded TOW, and carded fibre out'
  if (role === 'carding-attendant') return 'Carding line operations and attendance tracking'
  if (role === 'baling-supervisor') return 'Can convert BRS stock into coded bales'
  if (role === 'baler') return 'Bale compression and barcode label operations'
  if (role === 'silage-supervisor') return 'Can create coded silage bag stock records and labels'
  if (role === 'silage-operator') return 'Silage processing operations and attendance tracking'
  if (role === 'harvesting-supervisor') return 'Can enter kg for any clocked-in harvester'
  return 'No app access; attendance clock-in only'
}

function getInclusiveDays(fromDate, toDate) {
  const from = new Date(fromDate)
  const to = new Date(toDate)
  const diffMs = to.getTime() - from.getTime()
  return Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1)
}

function listDatesInRange(fromDate, toDate) {
  const dates = []
  const cursor = new Date(fromDate)
  const end = new Date(toDate)
  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10))
    cursor.setDate(cursor.getDate() + 1)
  }
  return dates
}

function countMondaySaturdayWorkDays(fromDate, toDate) {
  return listDatesInRange(fromDate, toDate).filter((dateStr) => {
    const day = new Date(`${dateStr}T12:00:00`).getDay()
    return day >= 1 && day <= 6
  }).length
}

function buildBatchNumber(startYear, fieldNumber) {
  return `${startYear}-${String(fieldNumber).padStart(3, '0')}`
}

function normalizeBatchNumber(batchNumber) {
  const [yearPart, fieldPart] = String(batchNumber ?? '').split('-')
  const year = Number(yearPart)
  const field = Number(fieldPart)
  if (Number.isNaN(year) || Number.isNaN(field)) {
    return String(batchNumber ?? '')
  }
  return buildBatchNumber(year, field)
}


function getInvoiceDescriptionFromProductCode(productCode) {
  const code = String(productCode ?? '').trim().toUpperCase()
  if (code === 'UBR') {
    return 'Unbrushed pineapple leaf fibre'
  }
  if (code === 'BRS') {
    return 'Brushed pineapple leaf fibre'
  }
  if (code === 'TOW') {
    return 'Residue pineapple leaf fibre'
  }
  if (code === 'PUR') {
    return 'Purified pineapple leaf fibre'
  }
  if (/^CAR\d+$/.test(code)) {
    return `Carded pineapple leaf fibre, length ${code.slice(3)}`
  }
  if (code === 'SLG25') {
    return 'Pineapple leaf silage DM25%'
  }
  if (code === 'SLG35' || code === 'SLG') {
    return 'Pineapple leaf silage DM35%'
  }
  if (code === 'CUS') {
    return ''
  }
  return 'Custom Item'
}

const FIRST_INVOICE_NUMBER = 1096

function canEditInvoiceDocument(document, options = {}) {
  const { canEditFinalized = false } = options
  if (document?.documentType === 'proforma') {
    return document?.status !== 'converted'
  }
  if (isSampleDocument(document)) {
    if (document?.status === 'draft') {
      return true
    }
    return Boolean(canEditFinalized) && isFinalizedStockDocument(document)
  }
  if (document?.status === 'draft') {
    return true
  }
  if (canEditFinalized && isFinalizedStockDocument(document)) {
    return true
  }
  return false
}

function isInvoiceDocumentEditable(document) {
  return canEditInvoiceDocument(document)
}

function isSampleDocument(document) {
  return document?.documentType === 'sample'
}

function lineIsFreeSample(item, documentType) {
  return documentType === 'sample' || Boolean(item?.sample)
}

function isFinalizedStockDocument(document) {
  return (
    (document?.documentType === 'invoice' || isSampleDocument(document)) &&
    (document?.status === 'finalized' || document?.status === 'confirmed')
  )
}

function commercialDocumentLabel(documentType) {
  if (documentType === 'proforma') {
    return 'Proforma'
  }
  if (documentType === 'sample') {
    return 'Sample'
  }
  if (documentType === 'packing-list') {
    return 'Packing list'
  }
  return 'Invoice'
}

function canFinalizeInvoiceDocument(document) {
  return (
    (document?.documentType === 'invoice' || isSampleDocument(document)) &&
    document?.status === 'draft'
  )
}

function canDeleteUnfinalizedDocument(document, documents = []) {
  if (!document || document.documentType === 'packing-list') {
    return false
  }
  if (document.documentType === 'proforma') {
    return document.status !== 'converted'
  }
  if (isSampleDocument(document)) {
    return document.status === 'draft'
  }
  if (document.documentType !== 'invoice' || document.status !== 'draft') {
    return false
  }
  return !findPackingListForInvoice(document, documents)
}

function nextCommercialSequence(documents, documentType) {
  const used = new Set()
  for (const item of documents ?? []) {
    if (item?.documentType !== documentType) {
      continue
    }
    const value = Number(String(item.documentNumber).replace(/[^\d]/g, ''))
    if (!Number.isNaN(value)) {
      used.add(value)
    }
  }
  let next = documentType === 'sample' ? 1 : FIRST_INVOICE_NUMBER
  while (used.has(next)) {
    next += 1
  }
  return next
}

function getInvoiceDocumentStatusLabel(document, documents) {
  return getCommercialDocumentStatusLabel(document, documents)
}

function mapDocumentItemsToLineItems(items) {
  return items.map((item, index) => {
    const product = item.product === 'SLG' ? 'SLG35' : item.product
    const savedAllocations = normalizeItemStockAllocations(item)
    return {
      id: `LINE-${Date.now()}-${index + 1}`,
      product,
      customDescription: product === 'CUS' ? item.description : '',
      quantityKg: String(item.quantityKg),
      rate: String(item.rate),
      sample: Boolean(item.sample),
      vatEnabled: Boolean(item.vatEnabled),
      stockAllocations:
        savedAllocations.length > 0
          ? savedAllocations.map((allocation, allocationIndex) => ({
              id: `ALLOC-${Date.now()}-${index + 1}-${allocationIndex + 1}`,
              stockCode: allocation.stockCode,
              stockForm: allocation.stockForm ?? '',
              quantityKg: String(allocation.quantityKg),
            }))
          : productRequiresStock(product)
            ? [createEmptyStockAllocation()]
            : [],
    }
  })
}

const INVOICE_BANK_DETAILS_BY_CURRENCY = {
  KES: {
    bankName: 'STANDARD CHARTERED BANK',
    accountNumber: '0102488985500',
    currency: 'KES',
    accountName: 'MANANASI FIBRE LIMITED',
    swiftCode: 'SCBLKENXXX',
  },
  USD: {
    bankName: 'STANDARD CHARTERED BANK',
    bankAddress: 'THE HUB, KAREN, NAIROBI',
    branchCode: '02',
    accountNumber: '8702488985500',
    currency: 'USD',
    accountName: 'MANANASI FIBRE LIMITED',
  },
}

function getInvoiceBankDetails(currency) {
  return currency === 'KES'
    ? INVOICE_BANK_DETAILS_BY_CURRENCY.KES
    : INVOICE_BANK_DETAILS_BY_CURRENCY.USD
}

function InvoiceBankDetailsBlock({ currency }) {
  const details = getInvoiceBankDetails(currency)
  return (
    <div className="invoice-bank-details">
      <p><strong>Bank details</strong></p>
      <p>{details.bankName}</p>
      {details.bankAddress ? <p>{details.bankAddress}</p> : null}
      {details.branchCode ? <p>Branch code: {details.branchCode}</p> : null}
      <p>Account number: {details.accountNumber}</p>
      <p>Currency: {details.currency}</p>
      <p>Account name: {details.accountName}</p>
      {details.swiftCode ? <p>SWIFT code: {details.swiftCode}</p> : null}
    </div>
  )
}

function buildBarcodeBits(value) {
  const text = String(value ?? '')
  let bits = '1010'
  for (const char of text) {
    bits += char.charCodeAt(0).toString(2).padStart(7, '0')
    bits += '0'
  }
  bits += '1011'
  return bits
}

function getBaleSerialFromCode(baleCode) {
  const serial = Number(String(baleCode ?? '').split('-').slice(-1)[0])
  return Number.isNaN(serial) ? 0 : serial
}

function printBaleLabelsPdf(records, filename, options = {}) {
  if (!Array.isArray(records) || records.length === 0) {
    return 0
  }
  const showWeight = Boolean(options.showWeight)
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const marginX = 10
  const marginY = 10
  const gapX = 6
  const gapY = 6
  const columns = 2
  const labelWidth = (pageWidth - marginX * 2 - gapX) / columns
  const labelHeight = showWeight ? 60 : 52
  const rowsPerPage = Math.floor((pageHeight - marginY * 2 + gapY) / (labelHeight + gapY))
  const maxPerPage = rowsPerPage * columns

  records.forEach((record, index) => {
    if (index > 0 && index % maxPerPage === 0) {
      pdf.addPage()
    }
    const pageIndex = index % maxPerPage
    const row = Math.floor(pageIndex / columns)
    const col = pageIndex % columns
    const labelX = marginX + col * (labelWidth + gapX)
    const labelY = marginY + row * (labelHeight + gapY)

    pdf.setDrawColor(0)
    pdf.setLineWidth(0.6)
    pdf.rect(labelX, labelY, labelWidth, labelHeight)

    const bits = buildBarcodeBits(record.baleCode)
    const barcodeAreaWidth = labelWidth - 12
    const barcodeAreaHeight = 24
    const barWidth = barcodeAreaWidth / bits.length
    const barcodeStartX = labelX + 6
    const barcodeStartY = labelY + 10

    pdf.setFillColor(0, 0, 0)
    bits.split('').forEach((bit, bitIndex) => {
      if (bit === '1') {
        pdf.rect(
          barcodeStartX + bitIndex * barWidth,
          barcodeStartY,
          Math.max(0.2, barWidth),
          barcodeAreaHeight,
          'F',
        )
      }
    })

    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    if (showWeight) {
      pdf.setFontSize(14)
      pdf.text(`${record.baleWeightKg} kg`, labelX + labelWidth / 2, labelY + 42, { align: 'center' })
      pdf.setFontSize(11)
      pdf.text(record.baleCode, labelX + labelWidth / 2, labelY + 50, { align: 'center' })
    } else {
      pdf.setFontSize(11)
      pdf.text(record.baleCode, labelX + labelWidth / 2, labelY + 42, { align: 'center' })
    }
  })

  pdf.save(filename)
  return records.length
}

function printSilageLabelsPdf(records, filename, baggingDate) {
  if (!Array.isArray(records) || records.length === 0) {
    return 0
  }
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const marginX = 8
  const marginY = 8
  const gapX = 3
  const gapY = 2
  const columns = 4
  const rowsPerPage = 8
  const maxPerPage = columns * rowsPerPage
  const labelWidth = (pageWidth - marginX * 2 - gapX * (columns - 1)) / columns
  const labelHeight = (pageHeight - marginY * 2 - gapY * (rowsPerPage - 1)) / rowsPerPage

  records.forEach((record, index) => {
    if (index > 0 && index % maxPerPage === 0) {
      pdf.addPage()
    }
    const pageIndex = index % maxPerPage
    const row = Math.floor(pageIndex / columns)
    const col = pageIndex % columns
    const labelX = marginX + col * (labelWidth + gapX)
    const labelY = marginY + row * (labelHeight + gapY)
    const labelCode = migrateLegacySilageBagCode(record.bagCode, record)

    pdf.setDrawColor(0)
    pdf.setLineWidth(0.4)
    pdf.rect(labelX, labelY, labelWidth, labelHeight)

    const bits = buildBarcodeBits(labelCode)
    const barcodeAreaWidth = labelWidth - 4
    const barcodeAreaHeight = labelHeight * 0.38
    const barWidth = barcodeAreaWidth / bits.length
    const barcodeStartX = labelX + 2
    const barcodeStartY = labelY + labelHeight * 0.1

    pdf.setFillColor(0, 0, 0)
    bits.split('').forEach((bit, bitIndex) => {
      if (bit === '1') {
        pdf.rect(
          barcodeStartX + bitIndex * barWidth,
          barcodeStartY,
          Math.max(0.15, barWidth),
          barcodeAreaHeight,
          'F',
        )
      }
    })

    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    const codeFontSize = labelCode.length > 24 ? 5 : labelCode.length > 20 ? 5.5 : 6.5
    pdf.setFontSize(codeFontSize)
    pdf.text(labelCode, labelX + labelWidth / 2, labelY + labelHeight * 0.72, {
      align: 'center',
      maxWidth: labelWidth - 3,
    })
    if (baggingDate) {
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(5.5)
      pdf.text(
        `Bagged: ${formatDisplayDate(baggingDate)}`,
        labelX + labelWidth / 2,
        labelY + labelHeight * 0.9,
        { align: 'center', maxWidth: labelWidth - 3 },
      )
    }
  })

  pdf.save(filename)
  return records.length
}

function buildDecorticationAssignmentsFromRecords(decorticationRecords) {
  const assignmentMap = {}
  decorticationRecords.forEach((record) => {
    const batchNumber = normalizeBatchNumber(record.batchNumber)
    const key = `${record.date}__${record.machine}__${record.shiftNumber}__${batchNumber}`
    if (!assignmentMap[key]) {
      assignmentMap[key] = {
        id: `ASG-${record.date}-${record.machine}-${record.shiftNumber}-${batchNumber}`,
        date: record.date,
        machine: record.machine,
        shiftNumber: record.shiftNumber,
        batchNumber,
        supervisorId: record.supervisorId,
        supervisorName: record.supervisorName,
        operatorIds: record.operatorIds,
        operatorNames: record.operatorNames,
      }
    }
  })
  return Object.values(assignmentMap)
}

function HomePage({ employees, records, clockedInIds, purificationRuns = [] }) {
  const totalKgInView = records.reduce((sum, record) => sum + record.kg, 0)
  const totalPayoutInView = records.reduce((sum, record) => sum + record.wageKes, 0)
  const fibreSentForDryingKg = summarizeFibreSentForDrying(purificationRuns)

  return (
    <section className="panel">
      <h2>Operations Dashboard</h2>
      <p>
        Welcome to the pineapple fibre business management system. The main workflows are
        now connected to employees, clock-in status, and harvesting pay calculation.
      </p>
      <div className="kpi-grid">
        <article className="card">
          <h3>Employees</h3>
          <p>{employees.length} registered</p>
        </article>
        <article className="card">
          <h3>Clocked In Today</h3>
          <p>{clockedInIds.length} active workers</p>
        </article>
        <article className="card">
          <h3>Harvested (Last 30 days)</h3>
          <p>{totalKgInView.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Estimated Payout (Last 30 days)</h3>
          <p>KES {totalPayoutInView.toLocaleString()}</p>
        </article>
        <article className="card">
          <h3>Sent for drying</h3>
          <p>{fibreSentForDryingKg.toLocaleString()} kg</p>
        </article>
      </div>
      <p className="inline-hint">
        Sent for drying is reactor input still waiting for a dried weight. Recording that weight
        removes the full run input from this total, not the dried output kilograms.
      </p>
      <div className="card-grid">
        {activityModules.map((activity) => (
          <article key={activity.id} className="card">
            <h3>{activity.name}</h3>
            <p>{activity.summary}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function ActivityPage({ name, summary }) {
  return (
    <section className="panel">
      <h2>{name}</h2>
      <p>{summary}</p>
      <div className="placeholder">
        This is a starter module. Next step: define data fields, forms, and reports for{' '}
        {name.toLowerCase()}.
      </div>
    </section>
  )
}

function nextCustomerId(customers) {
  const maxNumber = customers.reduce((max, customer) => {
    const match = String(customer.id ?? '').match(/^CUST-(\d+)$/)
    if (!match) {
      return max
    }
    return Math.max(max, Number(match[1]))
  }, 0)
  return `CUST-${String(maxNumber + 1).padStart(3, '0')}`
}

function CustomersPage({ customers, onAddCustomer, readOnly = false }) {
  const [name, setName] = useState('')
  const [addressLine1, setAddressLine1] = useState('')
  const [addressLine2, setAddressLine2] = useState('')
  const [city, setCity] = useState('')
  const [postCode, setPostCode] = useState('')
  const [country, setCountry] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [companyRegistration, setCompanyRegistration] = useState('')
  const [submitStatus, setSubmitStatus] = useState('')
  const [customerFormOpen, setCustomerFormOpen] = useState(false)

  function handleSubmit(event) {
    event.preventDefault()
    if (readOnly) {
      return
    }
    const missingFields = []
    if (!name.trim()) {
      missingFields.push('Customer Name')
    }
    if (!addressLine1.trim()) {
      missingFields.push('Customer Address Line 1')
    }
    if (!city.trim()) {
      missingFields.push('City')
    }
    if (!country.trim()) {
      missingFields.push('Country')
    }
    if (missingFields.length > 0) {
      setSubmitStatus(`Please fill in the required fields: ${missingFields.join(', ')}.`)
      return
    }
    const addedName = name.trim()
    onAddCustomer({
      name: name.trim(),
      addressLine1: addressLine1.trim(),
      addressLine2: addressLine2.trim(),
      city: city.trim(),
      postCode: postCode.trim(),
      country: country.trim(),
      email: email.trim(),
      phone: phone.trim(),
      companyRegistration: companyRegistration.trim(),
    })
    setName('')
    setAddressLine1('')
    setAddressLine2('')
    setCity('')
    setPostCode('')
    setCountry('')
    setEmail('')
    setPhone('')
    setCompanyRegistration('')
    setSubmitStatus(`Customer "${addedName}" added successfully.`)
  }

  return (
    <section className="panel">
      <h2>Customers</h2>
      <p>Register and maintain your full customer list for invoice selection.</p>

      {readOnly ? (
        <p className="inline-hint">Director view: customer records are read-only.</p>
      ) : (
      <CollapsibleSection
        sectionId="add"
        title="Add Customer"
        isOpen={customerFormOpen}
        onToggle={() => setCustomerFormOpen((open) => !open)}
      >
        <form className="stacked-form" onSubmit={handleSubmit}>
          <label>
            Customer Name (required)
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label>
            Customer Address Line 1 (required)
            <input
              value={addressLine1}
              onChange={(event) => setAddressLine1(event.target.value)}
              required
            />
          </label>
          <label>
            Customer Address Line 2
            <input value={addressLine2} onChange={(event) => setAddressLine2(event.target.value)} />
          </label>
          <label>
            City (required)
            <input
              value={city}
              onChange={(event) => setCity(event.target.value)}
              required
            />
          </label>
          <label>
            Post code
            <input value={postCode} onChange={(event) => setPostCode(event.target.value)} />
          </label>
          <label>
            Country (required)
            <input
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              required
            />
          </label>
          <label>
            Email address
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Phone
            <input value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
          <label>
            Company registration
            <input
              value={companyRegistration}
              onChange={(event) => setCompanyRegistration(event.target.value)}
            />
          </label>
          <button type="submit">Add Customer</button>
        </form>
        {submitStatus ? <div className="placeholder">{submitStatus}</div> : null}
        <div className="placeholder">
          Required: customer name, address line 1, city, and country. Email, phone, post code, address
          line 2, and company registration are optional.
        </div>
      </CollapsibleSection>
      )}

      <h3>Customer Register</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Customer Name</th>
              <th>Address</th>
              <th>Registration</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.id}>
                <td>{customer.id}</td>
                <td>{customer.name}</td>
                <td>
                  {[
                    customer.addressLine1,
                    customer.addressLine2,
                    customer.city,
                    customer.postCode,
                    customer.country,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </td>
                <td>{customer.companyRegistration || 'N/A'}</td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan="4">No customers yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function InvoicingPage({
  customers,
  invoiceDocuments,
  invoiceStockCatalog,
  onCreateDocument,
  onUpdateDocument,
  onFinalizeDocument,
  onConvertToInvoice,
  onConvertToPackingList,
  onUpdatePackingList,
  onFinalizePackingList,
  onDeleteDocument,
  readOnly = false,
  canEditFinalizedInvoices = false,
}) {
  const { openSection } = usePageSection()
  const [documentType, setDocumentType] = useState('proforma')
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10))
  const [origin, setOrigin] = useState('Kenya')
  const [currency, setCurrency] = useState('USD')
  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id ?? '')
  const [lineItems, setLineItems] = useState([])
  const cardedProductCodes = Array.from(
    new Set(
      [
        ...(invoiceStockCatalog ?? []).map((option) => option.productSuffix),
        ...lineItems.map((item) => item.product),
      ].filter((code) => /^CAR\d+$/.test(String(code ?? ''))),
    ),
  ).sort()
  const productCodeOptions = [
    'UBR',
    'BRS',
    'TOW',
    'PUR',
    ...cardedProductCodes,
    'SLG25',
    'SLG35',
    'CUS',
  ]
  const CUSTOM_INVOICE_DESCRIPTION_LIMIT = 30
  const [hsCode, setHsCode] = useState('53050090')
  const [paymentTerms, setPaymentTerms] = useState('30% deposit, balance upon arrival at port')
  const [shippingTerms, setShippingTerms] = useState('CIF Nansha')
  const [notes, setNotes] = useState('')
  const [packingLineItems, setPackingLineItems] = useState([])
  const [selectedDocumentId, setSelectedDocumentId] = useState('')
  const [editingDocumentId, setEditingDocumentId] = useState('')
  const editingDocumentIdRef = useRef('')
  const [formStatus, setFormStatus] = useState('')
  const [invoiceFormOpen, setInvoiceFormOpen] = useState(false)
  const [documentRegisterOpen, setDocumentRegisterOpen] = useState(false)
  const [documentSearch, setDocumentSearch] = useState('')
  const documentViewRef = useRef(null)

  const sortedDocuments = [...invoiceDocuments].sort((a, b) =>
    a.createdAt === b.createdAt
      ? String(b.documentNumber).localeCompare(String(a.documentNumber))
      : b.createdAt.localeCompare(a.createdAt),
  )
  const documentQuery = documentSearch.trim().toLowerCase()
  const registerDocuments = documentQuery
    ? sortedDocuments.filter((doc) => {
        const haystack = [
          getCommercialDocumentTypeLabel(doc),
          doc.documentNumber,
          doc.invoiceDate,
          doc.invoiceDate ? formatDisplayDate(doc.invoiceDate) : '',
          doc.customerName,
          doc.notes,
          doc.hsCode,
          doc.origin,
          getInvoiceDocumentStatusLabel(doc, invoiceDocuments),
          ...(doc.items ?? []).flatMap((item) => [item.product, item.description]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return haystack.includes(documentQuery)
      })
    : sortedDocuments

  const selectedDocument = documentQuery
    ? (registerDocuments.find((item) => item.id === selectedDocumentId) ??
      registerDocuments[0] ??
      null)
    : (sortedDocuments.find((item) => item.id === selectedDocumentId) ?? sortedDocuments[0] ?? null)
  const editingDocument =
    invoiceDocuments.find((item) => item.id === editingDocumentId) ?? null
  const isEditingPackingList = editingDocument?.documentType === 'packing-list'
  const selectedCustomer = customers.find((item) => item.id === selectedCustomerId) ?? null
  const selectedCustomerAddress = selectedCustomer
    ? [
        selectedCustomer.addressLine1,
        selectedCustomer.addressLine2,
        selectedCustomer.city,
        selectedCustomer.postCode,
        selectedCustomer.country,
      ]
        .filter(Boolean)
        .join(', ')
    : ''

  useEffect(() => {
    if (lineItems.length === 0) {
      setLineItems([
        {
          id: `LINE-${Date.now()}`,
          product: 'UBR',
          customDescription: '',
          quantityKg: '',
          rate: '',
          sample: false,
          vatEnabled: false,
          stockAllocations: [createEmptyStockAllocation()],
        },
      ])
    }
  }, [lineItems])

  const computedLineItems = lineItems.map((item) => {
    const quantityValue = Number(item.quantityKg)
    const sampleLine = lineIsFreeSample(item, documentType)
    const rateValue = sampleLine ? 0 : Number(item.rate)
    const subtotal =
      Number.isNaN(quantityValue) || Number.isNaN(rateValue)
        ? 0
        : Number((quantityValue * rateValue).toFixed(2))
    const vatAmount =
      sampleLine || !item.vatEnabled ? 0 : Number((subtotal * 0.16).toFixed(2))
    const total = Number((subtotal + vatAmount).toFixed(2))
    return {
      ...item,
      description:
        item.product === 'CUS'
          ? String(item.customDescription ?? '')
          : getInvoiceDescriptionFromProductCode(item.product),
      subtotal,
      vatAmount,
      total,
    }
  })
  const invoiceSubtotal = Number(
    computedLineItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2),
  )
  const invoiceVatTotal = Number(
    computedLineItems.reduce((sum, item) => sum + item.vatAmount, 0).toFixed(2),
  )
  const invoiceGrandTotal = Number((invoiceSubtotal + invoiceVatTotal).toFixed(2))

  function handleAddProductLine() {
    setLineItems((prev) => [
      ...prev,
      {
        id: `LINE-${Date.now()}-${prev.length + 1}`,
        product: 'UBR',
        customDescription: '',
        quantityKg: '',
        rate: '',
        sample: false,
        vatEnabled: false,
        stockAllocations: [createEmptyStockAllocation()],
      },
    ])
  }

  function handleRemoveProductLine(lineId) {
    setLineItems((prev) => prev.filter((item) => item.id !== lineId))
  }

  function handleLineItemChange(lineId, field, value) {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== lineId) {
          return item
        }
        if (field === 'customDescription') {
          return { ...item, customDescription: String(value).slice(0, CUSTOM_INVOICE_DESCRIPTION_LIMIT) }
        }
        if (field === 'product') {
          return {
            ...item,
            product: value,
            stockAllocations: productRequiresStock(value) ? [createEmptyStockAllocation()] : [],
          }
        }
        if (field === 'sample') {
          return value
            ? { ...item, sample: true, rate: '0', vatEnabled: false }
            : { ...item, sample: false }
        }
        return { ...item, [field]: value }
      }),
    )
  }

  function handleStockAllocationChange(lineId, allocationId, field, value) {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== lineId) {
          return item
        }
        return {
          ...item,
          stockAllocations: (item.stockAllocations ?? []).map((allocation) => {
            if (allocation.id !== allocationId) {
              return allocation
            }
            if (field === 'stockCode') {
              const option = findStockOption(invoiceStockCatalog, value)
              return {
                ...allocation,
                stockCode: value,
                stockForm: option?.stockForm ?? '',
              }
            }
            return { ...allocation, [field]: value }
          }),
        }
      }),
    )
  }

  function handleAddStockAllocation(lineId) {
    setLineItems((prev) =>
      prev.map((item) =>
        item.id === lineId
          ? {
              ...item,
              stockAllocations: [...(item.stockAllocations ?? []), createEmptyStockAllocation()],
            }
          : item,
      ),
    )
  }

  function handleRemoveStockAllocation(lineId, allocationId) {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== lineId) {
          return item
        }
        const nextAllocations = (item.stockAllocations ?? []).filter(
          (allocation) => allocation.id !== allocationId,
        )
        return {
          ...item,
          stockAllocations:
            nextAllocations.length > 0 ? nextAllocations : [createEmptyStockAllocation()],
        }
      }),
    )
  }

  function getStockOptionsForAllocation(product, allocations, allocationId) {
    const usedCodes = new Set(
      (allocations ?? [])
        .filter((allocation) => allocation.id !== allocationId && allocation.stockCode)
        .map((allocation) => allocation.stockCode),
    )
    return filterStockOptionsForProduct(product, invoiceStockCatalog).filter(
      (option) => !usedCodes.has(option.stockCode),
    )
  }

  function resetCreateForm() {
    editingDocumentIdRef.current = ''
    setEditingDocumentId('')
    setDocumentType('proforma')
    setInvoiceDate(new Date().toISOString().slice(0, 10))
    setOrigin('Kenya')
    setCurrency('USD')
    setSelectedCustomerId(customers[0]?.id ?? '')
    setLineItems([])
    setHsCode('53050090')
    setPaymentTerms('30% deposit, balance upon arrival at port')
    setShippingTerms('CIF Nansha')
    setNotes('')
    resetPackingListForm()
    setInvoiceFormOpen(false)
    setFormStatus('')
  }

  function documentIsEditable(document) {
    if (document?.documentType === 'packing-list') {
      return canEditPackingList(document)
    }
    return canEditInvoiceDocument(document, { canEditFinalized: canEditFinalizedInvoices })
  }

  function resetPackingListForm() {
    setPackingLineItems([])
  }

  function handlePackingLineItemChange(lineId, field, value) {
    setPackingLineItems((prev) =>
      prev.map((item) => (item.id === lineId ? { ...item, [field]: value } : item)),
    )
  }

  function startEditingDocument(document) {
    if (readOnly) {
      return
    }
    if (!documentIsEditable(document)) {
      setFormStatus('This document cannot be edited.')
      return
    }
    if (document.documentType === 'packing-list') {
      editingDocumentIdRef.current = document.id
      setEditingDocumentId(document.id)
      setInvoiceDate(document.invoiceDate)
      setOrigin(document.origin)
      setHsCode(document.hsCode)
      setPackingLineItems(mapPackingListItemsToFormLines(document.items))
      setFormStatus(`Editing packing list ${document.documentNumber}.`)
      setSelectedDocumentId(document.id)
      setInvoiceFormOpen(true)
      openSection('packing-list')
      return
    }
    const matchedCustomer =
      customers.find((customer) => customer.id === document.customerId) ??
      customers.find((customer) => customer.name === document.customerName)
    editingDocumentIdRef.current = document.id
    setEditingDocumentId(document.id)
    setDocumentType(document.documentType)
    setInvoiceDate(document.invoiceDate)
    setOrigin(document.origin)
    setCurrency(document.currency ?? 'USD')
    setSelectedCustomerId(matchedCustomer?.id ?? '')
    setLineItems(mapDocumentItemsToLineItems(document.items))
    setHsCode(document.hsCode)
    setPaymentTerms(document.paymentTerms)
    setShippingTerms(document.shippingTerms)
    setNotes(document.notes ?? '')
    setFormStatus(
      `Editing ${commercialDocumentLabel(document.documentType).toLowerCase()} ${document.documentNumber}.`,
    )
    setSelectedDocumentId(document.id)
    setInvoiceFormOpen(true)
    openSection('create-document')
  }

  function buildDocumentInput() {
    return {
      documentType,
      invoiceDate,
      origin,
      currency,
      customerId: selectedCustomer?.id ?? '',
      customerName: selectedCustomer.name,
      customerAddress: selectedCustomerAddress,
      customerRegistration: selectedCustomer.companyRegistration,
      items: computedLineItems.map((item) => ({
        product: item.product.trim(),
        description: item.description.trim(),
        quantityKg: Number(Number(item.quantityKg).toFixed(2)),
        sample: lineIsFreeSample(item, documentType),
        rate: lineIsFreeSample(item, documentType) ? 0 : Number(Number(item.rate).toFixed(2)),
        vatEnabled: lineIsFreeSample(item, documentType) ? false : item.vatEnabled,
        vatRate: lineIsFreeSample(item, documentType) || !item.vatEnabled ? 0 : 0.16,
        subtotal: item.subtotal,
        vatAmount: item.vatAmount,
        amount: item.total,
        stockAllocations: productRequiresStock(item.product)
          ? (item.stockAllocations ?? [])
              .filter(
                (allocation) =>
                  String(allocation.stockCode ?? '').trim() &&
                  Number(allocation.quantityKg) > 0,
              )
              .map((allocation) => ({
                stockCode: String(allocation.stockCode).trim(),
                stockForm: allocation.stockForm,
                quantityKg: Number(Number(allocation.quantityKg).toFixed(2)),
              }))
          : null,
      })),
      hsCode: hsCode.trim(),
      paymentTerms: paymentTerms.trim(),
      shippingTerms: shippingTerms.trim(),
      notes: notes.trim(),
    }
  }

  function handleCreateDocument(event) {
    event.preventDefault()
    if (readOnly) {
      return
    }
    const hasInvalidLine = computedLineItems.some((item) => {
      const quantityValue = Number(item.quantityKg)
      const sampleLine = lineIsFreeSample(item, documentType)
      const rateValue = sampleLine ? 0 : Number(item.rate)
      const customDescriptionTooLong =
        item.product === 'CUS' &&
        String(item.customDescription ?? '').trim().length > CUSTOM_INVOICE_DESCRIPTION_LIMIT
      return (
        !item.product.trim() ||
        !item.description.trim() ||
        customDescriptionTooLong ||
        Number.isNaN(quantityValue) ||
        Number.isNaN(rateValue) ||
        quantityValue <= 0 ||
        (sampleLine ? rateValue < 0 : rateValue <= 0)
      )
    })
    if (!selectedCustomer) {
      setFormStatus('Select a customer before saving the document.')
      return
    }
    if (!invoiceDate || computedLineItems.length === 0 || hasInvalidLine) {
      setFormStatus('Complete all product lines with valid quantity and price before saving.')
      return
    }
    const stockValidationErrors = validateInvoiceStockLines(
      computedLineItems.map((item) => ({
        product: item.product,
        quantityKg: Number(item.quantityKg),
        stockAllocations: item.stockAllocations,
      })),
      invoiceStockCatalog,
    )
    if (stockValidationErrors.length > 0) {
      setFormStatus(stockValidationErrors[0])
      return
    }
    const activeDocumentId = editingDocumentId || editingDocumentIdRef.current
    if (activeDocumentId) {
      const editingDocument = invoiceDocuments.find((item) => item.id === activeDocumentId)
      const wasFinalized = isFinalizedStockDocument(editingDocument)
      const updated = onUpdateDocument(activeDocumentId, buildDocumentInput())
      if (!updated) {
        setFormStatus('This document could not be updated.')
        return
      }
      setSelectedDocumentId(updated.id)
      if (wasFinalized) {
        setFormStatus(
          `Invoice ${updated.documentNumber} updated. Stock has been restored — finalize again to deduct stock with the new details.`,
        )
        return
      }
      setFormStatus(
        `${commercialDocumentLabel(updated.documentType)} ${updated.documentNumber} saved.`,
      )
      return
    }
    const nextDocument = onCreateDocument(buildDocumentInput())
    if (!nextDocument) {
      setFormStatus('This document could not be created.')
      return
    }
    setSelectedDocumentId(nextDocument.id)
    editingDocumentIdRef.current = nextDocument.id
    setEditingDocumentId(nextDocument.id)
    setFormStatus(
      `${commercialDocumentLabel(nextDocument.documentType)} ${nextDocument.documentNumber} created as draft. This button now saves changes to that document.`,
    )
  }

  function handleDeleteDocument(document) {
    if (readOnly || !document || !canDeleteUnfinalizedDocument(document, invoiceDocuments)) {
      return
    }
    const label = commercialDocumentLabel(document.documentType).toLowerCase()
    const confirmed = window.confirm(
      `Delete ${label} ${document.documentNumber}? It will leave the register and that number can be used again.`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeleteDocument?.(document.id)
    if (!result?.ok) {
      setFormStatus(result?.message ?? 'This document could not be deleted.')
      return
    }
    if (editingDocumentId === document.id) {
      resetCreateForm()
    }
    if (selectedDocumentId === document.id) {
      setSelectedDocumentId('')
    }
    setFormStatus(result.message)
  }

  function handleFinalizeDocument(documentId) {
    if (readOnly) {
      return
    }
    const result = onFinalizeDocument(documentId)
    if (!result.ok) {
      setFormStatus(result.message)
      return
    }
    if (editingDocumentId === documentId) {
      resetCreateForm()
    }
    setFormStatus(result.message)
  }

  function handleConvertDocument(documentId) {
    if (readOnly) {
      return
    }
    const result = onConvertToInvoice(documentId)
    if (!result.ok) {
      setFormStatus(result.message)
      return
    }
    setSelectedDocumentId(result.document.id)
    setFormStatus(result.message)
  }

  function handleConvertToPackingList(documentId) {
    if (readOnly) {
      return
    }
    const result = onConvertToPackingList(documentId)
    if (!result.ok) {
      setFormStatus(result.message)
      return
    }
    setSelectedDocumentId(result.document.id)
    setFormStatus(result.message)
  }

  function handleFinalizePackingList(documentId) {
    if (readOnly) {
      return
    }
    const result = onFinalizePackingList(documentId)
    if (!result.ok) {
      setFormStatus(result.message)
      return
    }
    if (editingDocumentId === documentId) {
      resetCreateForm()
    }
    setFormStatus(result.message)
  }

  function handleSavePackingList(event) {
    event.preventDefault()
    if (readOnly || !editingDocumentId) {
      return
    }
    const input = buildPackingListInput({
      invoiceDate,
      origin,
      hsCode,
      lineItems: packingLineItems,
    })
    const validationErrors = validatePackingListItems(input.items)
    if (!invoiceDate || validationErrors.length > 0) {
      setFormStatus(validationErrors[0] ?? 'Complete all packing list lines before saving.')
      return
    }
    const updated = onUpdatePackingList(editingDocumentId, input)
    if (!updated) {
      setFormStatus('This packing list could not be updated.')
      return
    }
    setSelectedDocumentId(updated.id)
    setEditingDocumentId('')
    resetPackingListForm()
    setFormStatus(`Packing list ${updated.documentNumber} updated.`)
  }

  async function handlePrintDocumentPdf() {
    if (!selectedDocument) {
      return
    }
    if (selectedDocument.documentType === 'packing-list') {
      await printPackingListPdf(selectedDocument)
      return
    }
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: PDF_PAGE_FORMAT })
    const { left, top, right, contentWidth } = await drawMananasiCompanyHeader(pdf)
    const labelX = left
    const valueX = left + 36
    const valueWidth = contentWidth - 36
    const metaLabelX = left + 92
    const metaValueX = left + 122
    const lineHeight = 5

    const label =
      selectedDocument.documentType === 'proforma'
        ? 'Proforma number:'
        : selectedDocument.documentType === 'sample'
          ? 'Sample number:'
          : 'Invoice number:'
    const invoiceToLabel =
      selectedDocument.documentType === 'proforma'
        ? 'Proforma Invoice to:'
        : selectedDocument.documentType === 'sample'
          ? 'Sample to:'
          : 'Invoice to:'
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(11)
    pdf.text(invoiceToLabel, left, top + 55)
    pdf.setFontSize(9)
    pdf.text(label, metaLabelX, top + 55)
    pdf.setFont('helvetica', 'normal')
    pdf.text(String(selectedDocument.documentNumber), metaValueX, top + 55)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Date:', metaLabelX, top + 62)
    pdf.setFont('helvetica', 'normal')
    pdf.text(formatDisplayDate(selectedDocument.invoiceDate), metaValueX, top + 62)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Origin', metaLabelX, top + 69)
    pdf.setFont('helvetica', 'normal')
    pdf.text(selectedDocument.origin, metaValueX, top + 69)

    pdf.setFont('helvetica', 'bold')
    pdf.text(selectedDocument.customerName, left, top + 62)
    pdf.setFont('helvetica', 'normal')
    const customerLines = pdf.splitTextToSize(selectedDocument.customerAddress, 78)
    pdf.text(customerLines, left, top + 68)
    const customerBlockHeight = Math.max(customerLines.length, 1) * lineHeight
    pdf.text(
      `Company registration: ${selectedDocument.customerRegistration}`,
      left,
      top + 68 + customerBlockHeight + 2,
    )

    const tableTop = top + 88
    const rowH = 7
    const itemCount = selectedDocument.items.length
    const tableRowCount = itemCount + 2
    const colX = {
      product: left,
      description: left + 22,
      qty: left + 72,
      rate: left + 94,
      amount: left + 118,
      end: right,
    }

    pdf.setDrawColor(0)
    pdf.setLineWidth(0.5)
    pdf.rect(left, tableTop, contentWidth, rowH * tableRowCount)
    ;[colX.description, colX.qty, colX.rate, colX.amount].forEach((x) => {
      pdf.line(x, tableTop, x, tableTop + rowH * tableRowCount)
    })
    for (let rowIndex = 1; rowIndex < tableRowCount; rowIndex += 1) {
      pdf.line(left, tableTop + rowH * rowIndex, right, tableTop + rowH * rowIndex)
    }

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8.5)
    pdf.text('Product', colX.product + 1, tableTop + 4.8)
    pdf.text('Description', colX.description + 1, tableTop + 4.8)
    pdf.text('QTY (kg)', colX.qty + 1, tableTop + 4.8)
    pdf.text(`Rate (${selectedDocument.currency}/kg)`, colX.rate + 1, tableTop + 4.8)
    pdf.text('Amount', colX.amount + 1, tableTop + 4.8)

    pdf.setFont('helvetica', 'normal')
    selectedDocument.items.forEach((item, index) => {
      const y = tableTop + rowH * (index + 1) + 4.8
      pdf.text(String(item.product), colX.product + 1, y)
      pdf.text(pdf.splitTextToSize(String(item.description), 48)[0] ?? '', colX.description + 1, y)
      const sampleLine = lineIsFreeSample(item, selectedDocument.documentType)
      pdf.text(String(item.quantityKg), colX.qty + 1, y)
      pdf.text(sampleLine ? 'Sample' : String(Number(item.rate).toFixed(2)), colX.rate + 1, y)
      pdf.text(
        sampleLine
          ? 'No charge'
          : `${selectedDocument.currency} ${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
        colX.amount + 1,
        y,
      )
    })

    const totalRowY = tableTop + rowH * (itemCount + 1)
    pdf.setFont('helvetica', 'bold')
    if (selectedDocument.documentType === 'sample') {
      pdf.text('No charge', colX.product + 1, totalRowY + 4.8)
    }
    pdf.text('Total', colX.rate + 1, totalRowY + 4.8)
    pdf.text(
      `${selectedDocument.currency} ${selectedDocument.totalAmount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
      })}`,
      colX.amount + 1,
      totalRowY + 4.8,
    )

    const bankDetails = getInvoiceBankDetails(selectedDocument.currency)
    const bankDetailLines = [
      bankDetails.bankName,
      bankDetails.bankAddress,
      bankDetails.branchCode ? `Branch code: ${bankDetails.branchCode}` : null,
      `Account number: ${bankDetails.accountNumber}`,
      `Currency: ${bankDetails.currency}`,
      `Account name: ${bankDetails.accountName}`,
      bankDetails.swiftCode ? `SWIFT code: ${bankDetails.swiftCode}` : null,
    ].filter(Boolean)

    pdf.setFontSize(9)
    let footerY = tableTop + rowH * tableRowCount + 10
    footerY = drawInvoicePdfField(pdf, {
      labelX,
      valueX,
      valueWidth,
      y: footerY,
      lineHeight,
      label: 'HS Code',
      value: selectedDocument.hsCode,
    })
    footerY += 3
    footerY = drawInvoicePdfField(pdf, {
      labelX,
      valueX,
      valueWidth,
      y: footerY,
      lineHeight,
      label: 'Payment terms:',
      value: selectedDocument.paymentTerms,
    })
    footerY += 3
    footerY = drawInvoicePdfField(pdf, {
      labelX,
      valueX,
      valueWidth,
      y: footerY,
      lineHeight,
      label: 'Shipping:',
      value: selectedDocument.shippingTerms,
    })
    if (String(selectedDocument.notes ?? '').trim()) {
      footerY += 3
      footerY = drawInvoicePdfField(pdf, {
        labelX,
        valueX,
        valueWidth,
        y: footerY,
        lineHeight,
        label: 'Notes:',
        value: selectedDocument.notes,
      })
    }
    footerY += 3
    pdf.setFont('helvetica', 'bold')
    pdf.text('Bank details:', labelX, footerY)
    pdf.setFont('helvetica', 'normal')
    bankDetailLines.forEach((line, index) => {
      pdf.text(line, valueX, footerY + index * lineHeight)
    })
    footerY += Math.max(bankDetailLines.length, 1) * lineHeight + 3
    footerY = drawInvoicePdfField(pdf, {
      labelX,
      valueX,
      valueWidth,
      y: footerY,
      lineHeight,
      label: 'Authorised by:',
      value: 'James Boyd-Moss (Managing Director)',
    })

    if (isFinalizedCommercialDocument(selectedDocument)) {
      const stampDate = selectedDocument.finalizedAt?.slice(0, 10) ?? selectedDocument.invoiceDate
      drawMananasiStamp(pdf, {
        x: right - 64,
        y: footerY + 4,
        width: 62,
        height: 28,
        stampDate,
      })
    }

    const filePrefix =
      selectedDocument.documentType === 'proforma'
        ? 'proforma'
        : selectedDocument.documentType === 'sample'
          ? 'sample'
          : 'invoice'
    pdf.save(`${filePrefix}-${selectedDocument.documentNumber}.pdf`)
  }

  return (
    <section className="panel">
      <h2>Invoicing</h2>
      <p>
        Create a Proforma Invoice first, then convert it to an Invoice when the deal is confirmed.
        Finalized invoices can be converted to a packing list. A sample is free: the price stays at
        zero, and finalising it still takes the fibre out of stock.
      </p>

      {readOnly ? (
        <p className="inline-hint">Director view: invoices and proformas are read-only. You can view and print documents.</p>
      ) : null}

      {formStatus ? <div className="placeholder">{formStatus}</div> : null}

      {readOnly ? null : isEditingPackingList ? (
      <CollapsibleSection
        sectionId="packing-list"
        title="Edit Packing List"
        isOpen={invoiceFormOpen}
        onToggle={() => setInvoiceFormOpen((open) => !open)}
      >
        <form className="form-grid" onSubmit={handleSavePackingList}>
          <label>
            Date
            <input
              type="date"
              value={invoiceDate}
              onChange={(event) => setInvoiceDate(event.target.value)}
            />
          </label>
          <label>
            Origin
            <input value={origin} onChange={(event) => setOrigin(event.target.value)} />
          </label>
          <label>
            HS Code
            <input value={hsCode} onChange={(event) => setHsCode(event.target.value)} />
          </label>
          <button type="submit">Save Packing List</button>
          <button type="button" className="secondary-button" onClick={resetCreateForm}>
            Cancel Edit
          </button>
        </form>
        <p className="inline-hint">
          Bale/bag counts, CBM, and weights are calculated from the invoice for standard products.
          Packaging is assumed to weigh 0.25 kg per bale or bag. Custom (CUS) lines can be edited
          manually.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Description</th>
                <th>No of bales/bags</th>
                <th>Total CBM</th>
                <th>Gross (kg)</th>
                <th>Net (kg)</th>
              </tr>
            </thead>
            <tbody>
              {packingLineItems.map((item) => {
                const isCustomLine = packingListLineIsCustom(item)
                return (
                <tr key={item.id}>
                  <td>
                    <input value={item.product} disabled />
                  </td>
                  <td>
                    <input
                      value={item.description}
                      onChange={(event) =>
                        handlePackingLineItemChange(item.id, 'description', event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={item.baleCount}
                      disabled={!isCustomLine}
                      onChange={(event) =>
                        handlePackingLineItemChange(item.id, 'baleCount', event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.totalCbm}
                      disabled={!isCustomLine}
                      onChange={(event) =>
                        handlePackingLineItemChange(item.id, 'totalCbm', event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={item.grossKg}
                      disabled={!isCustomLine}
                      onChange={(event) =>
                        handlePackingLineItemChange(item.id, 'grossKg', event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={item.netKg}
                      disabled={!isCustomLine}
                      onChange={(event) =>
                        handlePackingLineItemChange(item.id, 'netKg', event.target.value)
                      }
                    />
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
      ) : (
      <CollapsibleSection
        sectionId="create-document"
        title={editingDocumentId ? 'Edit Document' : 'Create Document'}
        isOpen={invoiceFormOpen}
        onToggle={() => setInvoiceFormOpen((open) => !open)}
      >
        <form className="form-grid" onSubmit={handleCreateDocument}>
          <label>
            Document Type
            <select
              value={documentType}
              onChange={(event) => {
                const nextType = event.target.value
                setDocumentType(nextType)
                if (nextType === 'sample') {
                  setLineItems((prev) =>
                    prev.map((item) => ({ ...item, rate: '0', vatEnabled: false })),
                  )
                }
              }}
              disabled={Boolean(editingDocumentId)}
            >
              <option value="proforma">Proforma Invoice</option>
              <option value="invoice">Invoice</option>
              <option value="sample">Sample</option>
            </select>
          </label>
          {documentType === 'sample' ? (
            <p className="inline-hint">
              Samples are free. The price and VAT stay at zero, and finalising the sample removes
              the fibre from stock.
            </p>
          ) : null}
          <label>
            Date
            <input type="date" value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} />
          </label>
          <label>
            Origin
            <input value={origin} onChange={(event) => setOrigin(event.target.value)} />
          </label>
          <label>
            Currency
            <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <option value="USD">USD</option>
              <option value="KES">KES (Kenya Shillings)</option>
            </select>
          </label>
          <label>
            Customer
            <select
              value={selectedCustomerId}
              onChange={(event) => setSelectedCustomerId(event.target.value)}
            >
              <option value="">Select customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            HS Code
            <input value={hsCode} onChange={(event) => setHsCode(event.target.value)} />
          </label>
          <label className="full-width">
            Payment Terms
            <textarea
              value={paymentTerms}
              onChange={(event) => setPaymentTerms(event.target.value)}
              rows={4}
              placeholder="Enter detailed payment terms..."
            />
          </label>
          <label>
            Shipping
            <input value={shippingTerms} onChange={(event) => setShippingTerms(event.target.value)} />
          </label>
          <label className="full-width">
            Notes
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
              placeholder="Optional notes to appear on the document..."
            />
          </label>
          <button type="submit">
            {editingDocumentId
              ? 'Save Changes'
              : `Create ${commercialDocumentLabel(documentType)}`}
          </button>
          {editingDocumentId ? (
            <button type="button" className="secondary-button" onClick={resetCreateForm}>
              Cancel Edit
            </button>
          ) : null}
          {editingDocument && canDeleteUnfinalizedDocument(editingDocument, invoiceDocuments) && !readOnly ? (
            <button
              type="button"
              className="secondary-button"
              onClick={() => handleDeleteDocument(editingDocument)}
            >
              Delete draft
            </button>
          ) : null}
        </form>
        {!editingDocumentId ? (
          <div className="placeholder">
            New documents are saved as drafts. For each product line, split the quantity across one
            or more stock codes (for example two SLG25 batches or bag sizes on a single line). Custom
            (CUS) lines do not need stock. Stock is reduced when an invoice or a sample is finalised.
            Tick Sample on a line to give that product away free. Its price and VAT stay at zero, and
            the other lines keep their prices.
          </div>
        ) : null}
        <button type="button" onClick={handleAddProductLine}>
          Add Product
        </button>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Stock</th>
                <th>Quantity (kg)</th>
                <th>Price ({currency}/kg)</th>
                <th>VAT</th>
                <th>Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {computedLineItems.map((item) => {
                const stockOptions = filterStockOptionsForProduct(item.product, invoiceStockCatalog)
                const allocatedKg = sumStockAllocationKg(item.stockAllocations)
                const lineQuantityKg = Number(item.quantityKg)
                const stockTotalMismatch =
                  productRequiresStock(item.product) &&
                  !Number.isNaN(lineQuantityKg) &&
                  lineQuantityKg > 0 &&
                  Math.abs(allocatedKg - lineQuantityKg) > 0.05
                return (
                <tr key={item.id}>
                  <td>
                    <select
                      value={item.product}
                      onChange={(event) =>
                        handleLineItemChange(item.id, 'product', event.target.value)
                      }
                    >
                      <option value="">Select product code</option>
                      {productCodeOptions.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                    <input
                      value={item.product === 'CUS' ? item.customDescription : item.description}
                      onChange={(event) =>
                        handleLineItemChange(item.id, 'customDescription', event.target.value)
                      }
                      disabled={item.product !== 'CUS'}
                      maxLength={CUSTOM_INVOICE_DESCRIPTION_LIMIT}
                      placeholder={
                        item.product === 'CUS'
                          ? 'Enter custom item description (max 30 characters)'
                          : 'Auto-mapped description'
                      }
                    />
                  </td>
                  <td>
                    {productRequiresStock(item.product) ? (
                      <div className="stock-allocation-list">
                        {(item.stockAllocations ?? []).map((allocation) => {
                          const allocationOptions = getStockOptionsForAllocation(
                            item.product,
                            item.stockAllocations,
                            allocation.id,
                          )
                          const selectedStock = findStockOption(
                            invoiceStockCatalog,
                            allocation.stockCode,
                          )
                          return (
                            <div key={allocation.id} className="stock-allocation-row">
                              <select
                                value={allocation.stockCode}
                                onChange={(event) =>
                                  handleStockAllocationChange(
                                    item.id,
                                    allocation.id,
                                    'stockCode',
                                    event.target.value,
                                  )
                                }
                              >
                                <option value="">Select stock code</option>
                                {allocation.stockCode &&
                                !allocationOptions.some(
                                  (option) => option.stockCode === allocation.stockCode,
                                ) &&
                                selectedStock ? (
                                  <option value={allocation.stockCode}>
                                    {allocation.stockCode} ({selectedStock.totalKg} kg)
                                  </option>
                                ) : null}
                                {allocationOptions.map((option) => (
                                  <option
                                    key={`${option.stockForm}-${option.stockCode}`}
                                    value={option.stockCode}
                                  >
                                    {option.stockCode} ({option.totalKg} kg
                                    {option.quantityLabel != null
                                      ? `, ${option.quantityLabel} units`
                                      : ''}
                                    )
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                min="0.1"
                                step="0.1"
                                className="table-inline-input"
                                value={allocation.quantityKg}
                                onChange={(event) =>
                                  handleStockAllocationChange(
                                    item.id,
                                    allocation.id,
                                    'quantityKg',
                                    event.target.value,
                                  )
                                }
                                placeholder="kg from this stock"
                                aria-label={`Quantity from ${allocation.stockCode || 'stock'}`}
                              />
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => handleRemoveStockAllocation(item.id, allocation.id)}
                                disabled={(item.stockAllocations ?? []).length <= 1}
                              >
                                Remove
                              </button>
                            </div>
                          )
                        })}
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => handleAddStockAllocation(item.id)}
                          disabled={
                            (item.stockAllocations ?? []).length >= stockOptions.length ||
                            stockOptions.length === 0
                          }
                        >
                          Add stock source
                        </button>
                        <span className={`inline-hint${stockTotalMismatch ? ' staffing-warning' : ''}`}>
                          Allocated {allocatedKg} kg
                          {!Number.isNaN(lineQuantityKg) && lineQuantityKg > 0
                            ? ` of ${lineQuantityKg} kg on this line`
                            : ''}
                        </span>
                        {stockOptions.length === 0 ? (
                          <span className="inline-hint">No matching stock available for this product.</span>
                        ) : null}
                      </div>
                    ) : (
                      <span className="inline-hint">Not required for custom lines</span>
                    )}
                  </td>
                  <td>
                    <input
                      type="number"
                      min="1"
                      value={item.quantityKg}
                      onChange={(event) =>
                        handleLineItemChange(item.id, 'quantityKg', event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <label className="check-item">
                      <input
                        type="checkbox"
                        checked={lineIsFreeSample(item, documentType)}
                        disabled={documentType === 'sample'}
                        onChange={(event) =>
                          handleLineItemChange(item.id, 'sample', event.target.checked)
                        }
                      />
                      <span>Sample</span>
                    </label>
                    <input
                      type="number"
                      min={lineIsFreeSample(item, documentType) ? '0' : '0.01'}
                      step="0.01"
                      value={lineIsFreeSample(item, documentType) ? '0' : item.rate}
                      disabled={lineIsFreeSample(item, documentType)}
                      onChange={(event) =>
                        handleLineItemChange(item.id, 'rate', event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <label className="check-item">
                      <span>Add VAT</span>
                      <input
                        type="checkbox"
                        checked={lineIsFreeSample(item, documentType) ? false : item.vatEnabled}
                        disabled={lineIsFreeSample(item, documentType)}
                        onChange={(event) =>
                          handleLineItemChange(item.id, 'vatEnabled', event.target.checked)
                        }
                      />
                    </label>
                  </td>
                  <td>
                    {currency} {item.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td>
                    <button type="button" onClick={() => handleRemoveProductLine(item.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              )})}
              {computedLineItems.length === 0 && (
                <tr>
                  <td colSpan="7">No product lines. Click "Add Product" to start.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="kpi-grid">
          <article className="card">
            <h3>Subtotal</h3>
            <p>
              {currency} {invoiceSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
          </article>
          <article className="card">
            <h3>VAT Total</h3>
            <p>
              {currency} {invoiceVatTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
          </article>
          <article className="card">
            <h3>Grand Total</h3>
            <p>
              {currency} {invoiceGrandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
          </article>
        </div>
      </CollapsibleSection>
      )}

      <CollapsibleSection
        sectionId="register"
        title="Document register"
        isOpen={documentRegisterOpen}
        onToggle={() => setDocumentRegisterOpen((open) => !open)}
      >
      <div className="employee-search-toolbar">
        <label className="employee-search-field">
          Search documents
          <input
            type="search"
            value={documentSearch}
            onChange={(event) => setDocumentSearch(event.target.value)}
            placeholder="Number, customer, product, or status"
            aria-label="Search documents"
          />
        </label>
        {documentSearch.trim() ? (
          <button type="button" className="secondary-button" onClick={() => setDocumentSearch('')}>
            Clear search
          </button>
        ) : null}
      </div>
      <p className="inline-hint">
        Showing {registerDocuments.length} of {sortedDocuments.length} document
        {sortedDocuments.length === 1 ? '' : 's'}.
      </p>
      <div className="document-view-anchor" ref={documentViewRef}>
      {selectedDocument && (
        <>
          <div className="invoice-actions">
            <button type="button" onClick={handlePrintDocumentPdf}>
              Print Document
            </button>
            {documentIsEditable(selectedDocument) && !readOnly ? (
              <button type="button" onClick={() => startEditingDocument(selectedDocument)}>
                Edit
              </button>
            ) : null}
            {canFinalizeInvoiceDocument(selectedDocument) && !readOnly ? (
              <button type="button" onClick={() => handleFinalizeDocument(selectedDocument.id)}>
                Finalize
              </button>
            ) : null}
            {canFinalizePackingList(selectedDocument) && !readOnly ? (
              <button type="button" onClick={() => handleFinalizePackingList(selectedDocument.id)}>
                Finalize
              </button>
            ) : null}
            {selectedDocument.documentType === 'proforma' &&
            selectedDocument.status !== 'converted' &&
            !readOnly ? (
              <button type="button" onClick={() => handleConvertDocument(selectedDocument.id)}>
                Convert to Invoice
              </button>
            ) : null}
            {canConvertInvoiceToPackingList(selectedDocument, invoiceDocuments) && !readOnly ? (
              <button
                type="button"
                onClick={() => handleConvertToPackingList(selectedDocument.id)}
              >
                Convert to Packing List
              </button>
            ) : null}
          </div>
          {selectedDocument.documentType === 'packing-list' ? (
          <article className="invoice-sheet">
            <header className="invoice-top">
              <div>
                <h3>Mananasi Fibre Limited</h3>
                <p><strong>Address:</strong> P.O Box 14483, Nairobi 00800, Kenya</p>
                <p><strong>KRA PIN</strong> P052141076P</p>
                <p><strong>Contact</strong> info@mananasi-fibre.com | +254717903799</p>
              </div>
              <div className="invoice-logo-block">
                <img src={logoStandard} alt="Mananasi Fibre logo" className="invoice-logo-image" />
                <div>MANANASI FIBRE LTD</div>
              </div>
            </header>

            <section className="invoice-meta-grid">
              <div>
                <h4>Packing list for:</h4>
                <p><strong>{selectedDocument.customerName}</strong></p>
                <p>{selectedDocument.customerAddress}</p>
                <p>Company registration: {selectedDocument.customerRegistration}</p>
              </div>
              <div>
                <p><strong>Packing list no:</strong> {selectedDocument.documentNumber}</p>
                <p><strong>Date:</strong> {formatDisplayDate(selectedDocument.invoiceDate)}</p>
                <p><strong>Origin:</strong> {selectedDocument.origin}</p>
              </div>
            </section>

            <table className="invoice-line-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Description</th>
                  <th>No of bales/bags</th>
                  <th>Total CBM</th>
                  <th>Gross (kg)</th>
                  <th>Net (kg)</th>
                </tr>
              </thead>
              <tbody>
                {selectedDocument.items.map((item, index) => (
                  <tr key={`${selectedDocument.id}-${index + 1}`}>
                    <td>{item.product}</td>
                    <td>{item.description}</td>
                    <td>{Number(item.baleCount).toLocaleString()}</td>
                    <td>{Number(item.totalCbm).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td>{Number(item.grossKg).toLocaleString()}</td>
                    <td>{Number(item.netKg).toLocaleString()}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan="2"><strong>Total</strong></td>
                  <td>
                    <strong>
                      {(
                        selectedDocument.totals?.baleCount ??
                        computePackingListTotals(selectedDocument.items).baleCount
                      ).toLocaleString()}
                    </strong>
                  </td>
                  <td>
                    <strong>
                      {(
                        selectedDocument.totals?.totalCbm ??
                        computePackingListTotals(selectedDocument.items).totalCbm
                      ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </strong>
                  </td>
                  <td>
                    <strong>
                      {(
                        selectedDocument.totals?.grossKg ??
                        computePackingListTotals(selectedDocument.items).grossKg
                      ).toLocaleString()}
                    </strong>
                  </td>
                  <td>
                    <strong>
                      {(
                        selectedDocument.totals?.netKg ??
                        computePackingListTotals(selectedDocument.items).netKg
                      ).toLocaleString()}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>

            <section className="invoice-foot-grid">
              <p><strong>HS Code</strong> {selectedDocument.hsCode}</p>
              <p><strong>Authorised by:</strong> James Boyd-Moss (Director)</p>
              {isFinalizedCommercialDocument(selectedDocument) ? (
                <p className="inline-hint">Mananasi stamp is included on the printed PDF.</p>
              ) : null}
            </section>
          </article>
          ) : (
          <article className="invoice-sheet">
            <header className="invoice-top">
              <div>
                <h3>Mananasi Fibre Limited</h3>
                <p><strong>Address:</strong> P.O Box 14483, Nairobi 00800, Kenya</p>
                <p><strong>KRA PIN</strong> P052141076P</p>
                <p><strong>Contact</strong> info@mananasi-fibre.com | +254717903799</p>
              </div>
              <div className="invoice-logo-block">
                <img src={logoStandard} alt="Mananasi Fibre logo" className="invoice-logo-image" />
                <div>MANANASI FIBRE LTD</div>
              </div>
            </header>

            <section className="invoice-meta-grid">
              <div>
                <h4>
                  {selectedDocument.documentType === 'proforma'
                    ? 'Proforma Invoice to:'
                    : selectedDocument.documentType === 'sample'
                      ? 'Sample to:'
                      : 'Invoice to:'}
                </h4>
                <p><strong>{selectedDocument.customerName}</strong></p>
                <p>{selectedDocument.customerAddress}</p>
                <p>Company registration: {selectedDocument.customerRegistration}</p>
              </div>
              <div>
                <p>
                  <strong>
                    {selectedDocument.documentType === 'proforma'
                      ? 'Proforma number'
                      : selectedDocument.documentType === 'sample'
                        ? 'Sample number'
                        : 'Invoice number'}
                    :
                  </strong>{' '}
                  {selectedDocument.documentNumber}
                </p>
                {selectedDocument.documentType === 'sample' ? (
                  <p><strong>No charge</strong></p>
                ) : null}
                <p><strong>Date:</strong> {formatDisplayDate(selectedDocument.invoiceDate)}</p>
                <p><strong>Origin:</strong> {selectedDocument.origin}</p>
                <p><strong>Currency:</strong> {selectedDocument.currency}</p>
              </div>
            </section>

            <table className="invoice-line-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Description</th>
                  <th>QTY (kg)</th>
                  <th>Rate ({selectedDocument.currency}/kg)</th>
                  <th>VAT</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {selectedDocument.items.map((item, index) => (
                  <tr key={`${selectedDocument.id}-${index + 1}`}>
                    <td>{item.product}</td>
                    <td>{item.description}</td>
                    <td>{item.quantityKg.toLocaleString()}</td>
                    <td>
                      {lineIsFreeSample(item, selectedDocument.documentType)
                        ? 'Sample'
                        : item.rate.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      {lineIsFreeSample(item, selectedDocument.documentType)
                        ? 'No'
                        : item.vatEnabled
                          ? `${Math.round((item.vatRate ?? 0.16) * 100)}%`
                          : 'No'}
                    </td>
                    <td>
                      {lineIsFreeSample(item, selectedDocument.documentType)
                        ? 'No charge'
                        : `${selectedDocument.currency} ${item.amount.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}`}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan="5"><strong>Total</strong></td>
                  <td>
                    <strong>
                      {selectedDocument.currency}{' '}
                      {selectedDocument.totalAmount.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>

            <section className="invoice-foot-grid">
              <p><strong>HS Code</strong> {selectedDocument.hsCode}</p>
              <p><strong>Payment terms:</strong> {selectedDocument.paymentTerms}</p>
              <p><strong>Shipping:</strong> {selectedDocument.shippingTerms}</p>
              {String(selectedDocument.notes ?? '').trim() ? (
                <div className="invoice-notes">
                  <p><strong>Notes:</strong></p>
                  <p>{selectedDocument.notes}</p>
                </div>
              ) : null}
              <InvoiceBankDetailsBlock currency={selectedDocument.currency} />
              <p><strong>Authorised by:</strong> James Boyd-Moss (Managing Director)</p>
              {isFinalizedCommercialDocument(selectedDocument) &&
              (selectedDocument.documentType === 'invoice' ||
                selectedDocument.documentType === 'sample') ? (
                <p className="inline-hint">Mananasi stamp is included on the printed PDF.</p>
              ) : null}
            </section>
          </article>
          )}
        </>
      )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Number</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {registerDocuments.map((doc) => (
              <tr key={doc.id}>
                <td>{getCommercialDocumentTypeLabel(doc)}</td>
                <td>{doc.documentNumber}</td>
                <td>{formatDisplayDate(doc.invoiceDate)}</td>
                <td>{doc.customerName}</td>
                <td>
                  {doc.documentType === 'packing-list'
                    ? `${(doc.totals?.netKg ?? computePackingListTotals(doc.items).netKg).toLocaleString()} kg net`
                    : `${doc.currency} ${doc.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                </td>
                <td>{getInvoiceDocumentStatusLabel(doc, invoiceDocuments)}</td>
                <td>
                  <button type="button" onClick={() => { setSelectedDocumentId(doc.id); documentViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
                    View
                  </button>
                  {documentIsEditable(doc) && !readOnly ? (
                    <button type="button" onClick={() => startEditingDocument(doc)}>
                      Edit
                    </button>
                  ) : null}
                  {canFinalizeInvoiceDocument(doc) && !readOnly ? (
                    <button type="button" onClick={() => handleFinalizeDocument(doc.id)}>
                      Finalize
                    </button>
                  ) : null}
                  {canFinalizePackingList(doc) && !readOnly ? (
                    <button type="button" onClick={() => handleFinalizePackingList(doc.id)}>
                      Finalize
                    </button>
                  ) : null}
                  {canDeleteUnfinalizedDocument(doc, invoiceDocuments) && !readOnly ? (
                    <button type="button" className="secondary-button" onClick={() => handleDeleteDocument(doc)}>
                      Delete
                    </button>
                  ) : null}
                  {doc.documentType === 'proforma' && doc.status !== 'converted' && !readOnly ? (
                    <button type="button" onClick={() => handleConvertDocument(doc.id)}>
                      Convert to Invoice
                    </button>
                  ) : null}
                  {canConvertInvoiceToPackingList(doc, invoiceDocuments) && !readOnly ? (
                    <button type="button" onClick={() => handleConvertToPackingList(doc.id)}>
                      Convert to Packing List
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {registerDocuments.length === 0 && (
              <tr>
                <td colSpan="7">
                  {sortedDocuments.length === 0
                    ? 'No invoices yet. Create your first proforma invoice.'
                    : 'No documents match this search.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      </CollapsibleSection>
    </section>
  )
}

function CollapsibleSection({
  sectionId,
  title,
  isOpen,
  onToggle,
  children,
  canExpand = true,
  deniedMessage = 'You do not have permission to expand this section.',
}) {
  const frame = useSectionFrame(sectionId)
  if (frame === 'hidden') {
    return null
  }
  if (frame === 'page') {
    return (
      <section className="panel-section">
        <h3>{title}</h3>
        {!canExpand ? (
          <div className="section-denied">{deniedMessage}</div>
        ) : (
          <div className="section-content">{children}</div>
        )}
      </section>
    )
  }
  return (
    <section className="collapsible-section">
      <button
        type="button"
        className="section-toggle"
        onClick={onToggle}
        disabled={!canExpand}
      >
        <span>{title}</span>
        <span>{isOpen ? '▾' : '▸'}</span>
      </button>
      {!canExpand && <div className="section-denied">{deniedMessage}</div>}
      {isOpen && <div className="section-content">{children}</div>}
    </section>
  )
}

/** People who can sign in. Includes the leadership roster plus Joseph (0015) at the factory. */
const leadershipTeamEmployeeIds = new Set([
  '0001',
  '0008',
  '0013',
  '0003',
  '0012',
  '0015',
]) // Naomi, Doreen, Cosmas, David, Francis, Joseph Odhiambo Abong

const AUTH_SESSION_KEY = 'mananasiAuthLeadershipUserId'

function isAppAdmin(user) {
  return user?.role === 'admin'
}

function isDirectorUser(user) {
  return user?.role === 'director'
}

function canMutateAppData(user) {
  return Boolean(user) && !isDirectorUser(user)
}

function readAuthLeadershipId() {
  if (typeof sessionStorage === 'undefined') {
    return ''
  }
  try {
    return sessionStorage.getItem(AUTH_SESSION_KEY) ?? ''
  } catch {
    return ''
  }
}

function readValidAuthLeadershipId(employeeSource) {
  const raw = readAuthLeadershipId()
  if (!raw || !employeeSource.some((employee) => employee.id === raw)) {
    return ''
  }
  return raw
}

function isLeadershipTeamMember(employee) {
  if (!employee || employee.role === 'inactive') {
    return false
  }
  if (leadershipTeamEmployeeIds.has(employee.id)) {
    return true
  }
  return ['admin', 'harvesting-manager', 'production-manager', 'director'].includes(employee.role)
}

function employeeCanSignIn(employee, signInAccounts) {
  if (!employee || employee.role === 'inactive') {
    return false
  }
  if (isLeadershipTeamMember(employee)) {
    return true
  }
  const ids = signInAccounts instanceof Set ? signInAccounts : new Set((signInAccounts ?? []).map((item) => String(item?.id ?? item)))
  return ids.has(String(employee.id))
}

function canManageSignInAccounts(user, dataEntryPermissions) {
  if (!user || user.role === 'director' || user.role === 'inactive') {
    return false
  }
  return user.role === 'admin' || dataEntryPermissions?.has('employee-sign-in')
}

async function createSignInAccountWhenReady(payload) {
  let lastError = null
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await createSignInAccount(payload)
    } catch (error) {
      lastError = error
      if (!/not on the server yet/i.test(String(error?.message ?? ''))) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
  }
  throw lastError ?? new Error('That employee is not on the server yet.')
}

function buildLoginUsername(displayName) {
  return String(displayName ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9.]+/g, '')
}

function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const employee = await leadershipLogin(username, password)
      onLoginSuccess(employee.id)
      navigate('/', { replace: true })
    } catch (loginError) {
      setError(loginError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-layout">
      <section className="panel login-panel">
        <h1>Mananasi Fibre App</h1>
        <h2>Leadership sign in</h2>
        <p>
          Usernames match each person&apos;s display name: lowercase, spaces become dots (for example{' '}
          <code>naomi.wanjiku.mbugua</code>). A new employee gets a sign-in account from Sign-in
          accounts, and that account needs a password. If an original account has no password yet,
          leave the password field blank once, then set one.
        </p>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            Username
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              placeholder="e.g. naomi.wanjiku.mbugua"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="Leave blank until a password is set"
            />
          </label>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        {error ? <div className="placeholder">{error}</div> : null}
      </section>
    </div>
  )
}

function LeadershipAccountRow({ account, adminEmployeeId, adminPassword, onPasswordSaved, onRemoved }) {
  const [nextPassword, setNextPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setMessage('')
    setSaving(true)
    try {
      await setLeadershipPassword({
        adminEmployeeId,
        adminPassword,
        targetEmployeeId: account.employeeId,
        newPassword: nextPassword,
        confirmPassword,
      })
      setNextPassword('')
      setConfirmPassword('')
      setMessage('Password saved.')
      onPasswordSaved()
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    const confirmed = window.confirm(`Remove the sign-in account for ${account.name}?`)
    if (!confirmed) {
      return
    }
    setMessage('')
    setSaving(true)
    try {
      await removeSignInAccount({
        actorEmployeeId: adminEmployeeId,
        actorPassword: adminPassword,
        targetEmployeeId: account.employeeId,
      })
      setMessage('Sign-in account removed.')
      onRemoved?.(account.employeeId)
      onPasswordSaved()
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <tr>
      <td>{account.name}</td>
      <td>
        <code>{account.username}</code>
      </td>
      <td>
        {account.hasPassword
          ? 'Password saved'
          : 'Not set yet — they can sign in once with a blank password'}
      </td>
      <td>
        {account.canSetPassword ? (
          <div className="leadership-password-tools">
            <input
              type="password"
              value={nextPassword}
              onChange={(event) => setNextPassword(event.target.value)}
              placeholder="New password"
              autoComplete="new-password"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Confirm"
              autoComplete="new-password"
            />
            <button type="button" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save password'}
            </button>
            {account.canRemove ? (
              <button type="button" className="secondary-button" onClick={handleRemove} disabled={saving}>
                Remove sign-in
              </button>
            ) : null}
            {message ? <span className="inline-hint">{message}</span> : null}
          </div>
        ) : (
          <span className="inline-hint">An administrator sets this password.</span>
        )}
      </td>
    </tr>
  )
}

function LeadershipChangePasswordPage({ currentUser, canSignIn }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)

  if (!canSignIn) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setStatus('')
    setSaving(true)
    try {
      await changeLeadershipPassword({
        employeeId: currentUser.id,
        currentPassword,
        newPassword,
        confirmPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setStatus('Password updated successfully.')
    } catch (error) {
      setStatus(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel">
      <h2>Change password</h2>
      <p>
        Your sign-in username is <code>{buildLoginUsername(currentUser.name)}</code>.
      </p>
      <p className="inline-hint">
        If you have never set a password, leave the current password blank. Use at least 6 characters
        for your new password.
      </p>
      <form className="form-grid" onSubmit={handleSubmit}>
        <label>
          Current password
          <input
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            placeholder="Leave blank if not set yet"
          />
        </label>
        <label>
          New password
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            required
            minLength={6}
          />
        </label>
        <label>
          Confirm new password
          <input
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            required
            minLength={6}
          />
        </label>
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Update password'}
        </button>
      </form>
      {status ? <p className="inline-hint">{status}</p> : null}
    </section>
  )
}

function CreateSignInAccountForm({
  employees,
  actorEmployeeId,
  actorPassword,
  onActorPasswordChange,
  presetEmployeeId = '',
  onCreated,
}) {
  const candidates = employees.filter((employee) => employee.role !== 'inactive')
  const [targetEmployeeId, setTargetEmployeeId] = useState(presetEmployeeId || candidates[0]?.id || '')
  const [nextPassword, setNextPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const selectedId = presetEmployeeId || targetEmployeeId
  const selected = employees.find((employee) => employee.id === selectedId)
  const username = selected ? buildLoginUsername(selected.name) : ''

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setSaving(true)
    try {
      const result = await createSignInAccountWhenReady({
        actorEmployeeId,
        actorPassword,
        targetEmployeeId: selectedId,
        newPassword: nextPassword,
        confirmPassword,
      })
      setNextPassword('')
      setConfirmPassword('')
      const savedUsername = result?.username || username
      setMessage(`Sign-in account created. Username: ${savedUsername}`)
      onCreated?.(selectedId, savedUsername)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSaving(false)
    }
  }

  if (!selected) {
    return <p className="inline-hint">Every active employee already has a sign-in account.</p>
  }

  return (
    <form className="form-grid" onSubmit={handleSubmit}>
      {presetEmployeeId ? null : (
        <label>
          Employee
          <select value={selectedId} onChange={(event) => setTargetEmployeeId(event.target.value)}>
            {candidates.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name} ({employee.id})
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="inline-hint">
        Username: <code>{username || '—'}</code>
      </p>
      {onActorPasswordChange ? (
        <label>
          Your password
          <input
            type="password"
            value={actorPassword}
            onChange={(event) => onActorPasswordChange(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
      ) : null}
      <label>
        Password
        <input
          type="password"
          value={nextPassword}
          onChange={(event) => setNextPassword(event.target.value)}
          autoComplete="new-password"
          minLength={6}
          required
        />
      </label>
      <label>
        Confirm password
        <input
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          autoComplete="new-password"
          minLength={6}
          required
        />
      </label>
      <button type="submit" disabled={saving || !username}>
        {saving ? 'Creating…' : 'Create sign-in account'}
      </button>
      {message ? <p className="inline-hint">{message}</p> : null}
    </form>
  )
}

function LeadershipAccountsPage({
  currentUser,
  employees,
  signInAccounts,
  canManageSignIn,
  onSignInGranted,
  onSignInRemoved,
}) {
  const [adminPassword, setAdminPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [accounts, setAccounts] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [createMessage, setCreateMessage] = useState('')

  async function loadAccounts(password) {
    const result = await fetchLeadershipAccounts(currentUser.id, password)
    setAccounts(result.accounts)
    setUnlocked(true)
    setError('')
  }

  async function handleUnlock(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await loadAccounts(adminPassword)
    } catch (unlockError) {
      setUnlocked(false)
      setAccounts([])
      setError(unlockError.message)
    } finally {
      setLoading(false)
    }
  }

  const eligibleEmployees = employees.filter(
    (employee) => !employeeCanSignIn(employee, signInAccounts),
  )

  if (!canManageSignIn) {
    return <Navigate to="/" replace />
  }

  return (
    <section className="panel">
      <h2>Sign-in accounts</h2>
      <p>
        <Link to="/attendance">Back to attendance</Link>
      </p>
      <p>
        People with the “Create sign-in accounts” permission can add a sign-in account for an
        employee. Passwords are stored privately on the server and are not included in the general
        app data sync. An administrator still sets passwords for the original accounts.
      </p>

      {!unlocked ? (
        <form className="form-grid" onSubmit={handleUnlock}>
          <label>
            Confirm your password
            <input
              type="password"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="Required to unlock this page"
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? 'Verifying…' : 'Unlock account management'}
          </button>
        </form>
      ) : (
        <>
          <h3>New sign-in account</h3>
          <CreateSignInAccountForm
            employees={eligibleEmployees}
            actorEmployeeId={currentUser.id}
            actorPassword={adminPassword}
            presetEmployeeId=""
            onCreated={(employeeId, username) => {
              onSignInGranted(employeeId)
              setCreateMessage(`Created ${username}.`)
              loadAccounts(adminPassword)
            }}
          />
          {createMessage ? <p className="inline-hint">{createMessage}</p> : null}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Username</th>
                  <th>Password status</th>
                  <th>Set password</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <LeadershipAccountRow
                    key={account.employeeId}
                    account={account}
                    adminEmployeeId={currentUser.id}
                    adminPassword={adminPassword}
                    onPasswordSaved={() => loadAccounts(adminPassword)}
                    onRemoved={onSignInRemoved}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {error ? <div className="placeholder">{error}</div> : null}
    </section>
  )
}

function PageAccessAdminSection({
  employees,
  currentUser,
  pagePermissionOverrides,
  dataEntryPermissionOverrides,
  onSaveEmployeePageAccess,
  onSaveEmployeeDataEntryPermissions,
  onClearEmployeePageAccessOverride,
  onClearEmployeeDataEntryPermissionOverride,
}) {
  const isAdmin = currentUser?.role === 'admin'
  const sortedEmployees = useMemo(
    () => [...employees].sort(compareEmployeesByName),
    [employees],
  )
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(() => sortedEmployees[0]?.id ?? '')
  const [selectedPages, setSelectedPages] = useState(() => new Set(['dashboard']))
  const [selectedDataEntryPermissions, setSelectedDataEntryPermissions] = useState(() => new Set())
  const [saveNote, setSaveNote] = useState('')

  const pagePermissionSyncKey = selectedEmployeeId
    ? getPagePermissionSyncKey(selectedEmployeeId, pagePermissionOverrides, employees)
    : ''
  const dataEntryPermissionSyncKey = selectedEmployeeId
    ? getDataEntryPermissionSyncKey(selectedEmployeeId, dataEntryPermissionOverrides, employees)
    : ''

  useEffect(() => {
    if (!sortedEmployees.some((item) => item.id === selectedEmployeeId) && sortedEmployees[0]) {
      setSelectedEmployeeId(sortedEmployees[0].id)
    }
  }, [sortedEmployees, selectedEmployeeId])

  useEffect(() => {
    setSaveNote('')
  }, [selectedEmployeeId])

  useEffect(() => {
    if (!selectedEmployeeId) {
      return
    }
    setSelectedPages(new Set(getBasePageListForEditor(selectedEmployeeId, pagePermissionOverrides, employees)))
  }, [selectedEmployeeId, pagePermissionSyncKey, employees, pagePermissionOverrides])

  useEffect(() => {
    if (!selectedEmployeeId) {
      return
    }
    setSelectedDataEntryPermissions(
      new Set(
        getBaseDataEntryPermissionsForEditor(
          selectedEmployeeId,
          dataEntryPermissionOverrides,
          employees,
        ),
      ),
    )
  }, [selectedEmployeeId, dataEntryPermissionSyncKey, employees, dataEntryPermissionOverrides])

  function togglePage(pageId) {
    if (pageId === 'dashboard') {
      return
    }
    setSelectedPages((prev) => {
      const next = new Set(prev)
      if (next.has(pageId)) {
        next.delete(pageId)
      } else {
        next.add(pageId)
      }
      next.add('dashboard')
      return next
    })
  }

  function toggleDataEntryPermission(permissionId) {
    setSelectedDataEntryPermissions((prev) => {
      const next = new Set(prev)
      if (next.has(permissionId)) {
        next.delete(permissionId)
      } else {
        next.add(permissionId)
      }
      return next
    })
  }

  function handleSaveAccess() {
    onSaveEmployeePageAccess(selectedEmployeeId, [...selectedPages])
    onSaveEmployeeDataEntryPermissions(selectedEmployeeId, [...selectedDataEntryPermissions])
    setSaveNote('Saved page and data-entry access. The employee may need to sign out and back in.')
  }

  function handleUsePolicyDefaults() {
    onClearEmployeePageAccessOverride(selectedEmployeeId)
    onClearEmployeeDataEntryPermissionOverride(selectedEmployeeId)
    setSaveNote('Cleared custom access; organisation role defaults apply for this person.')
  }

  if (!isAdmin) {
    return null
  }

  const editablePageIds = PAGE_ACCESS_IDS.filter((id) => id !== 'dashboard')

  return (
    <section className="page-access-admin">
      <h3>Access and permissions (administrator)</h3>
      <p>
        Choose an employee, tick the pages they may open and the data they may enter, then save.
        Haulage requires both the <strong>Haulage</strong> page and{' '}
        <strong>Haulage trip creation</strong> and/or <strong>Haulage mileage, fuel, and maintenance</strong>{' '}
        data-entry permissions. Changes sync to the server; ask the person to sign out and back in.
      </p>
      <div className="form-grid page-access-admin-toolbar">
        <label>
          Employee
          <select
            value={selectedEmployeeId}
            onChange={(event) => setSelectedEmployeeId(event.target.value)}
          >
            {sortedEmployees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name} ({employee.id})
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="page-access-checkboxes">
        <legend>Allowed pages</legend>
        <label className="check-item page-access-dashboard-lock">
          <input type="checkbox" checked disabled />
          <span>{PAGE_ACCESS_LABELS.dashboard} (always on)</span>
        </label>
        {editablePageIds.map((pageId) => (
          <label key={pageId} className="check-item">
            <input
              type="checkbox"
              checked={selectedPages.has(pageId)}
              onChange={() => togglePage(pageId)}
            />
            <span>{PAGE_ACCESS_LABELS[pageId] ?? pageId}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="page-access-checkboxes">
        <legend>Data entry permissions</legend>
        {DATA_ENTRY_PERMISSION_IDS.map((permissionId) => (
          <label key={permissionId} className="check-item">
            <input
              type="checkbox"
              checked={selectedDataEntryPermissions.has(permissionId)}
              onChange={() => toggleDataEntryPermission(permissionId)}
            />
            <span>{DATA_ENTRY_PERMISSION_LABELS[permissionId] ?? permissionId}</span>
          </label>
        ))}
      </fieldset>
      <div className="page-access-admin-actions">
        <button type="button" onClick={handleSaveAccess}>
          Save access and permissions
        </button>
        <button type="button" className="button-quiet" onClick={handleUsePolicyDefaults}>
          Use policy defaults for this person
        </button>
      </div>
      {saveNote ? <p className="inline-hint">{saveNote}</p> : null}
    </section>
  )
}

function AddEmployeePage({
  employees,
  currentUser,
  currentUserDataEntryPermissions,
  onAddEmployee,
  onAddEmployeeRole,
  onSignInGranted,
  roleOptions = employeeRoleOptions,
  pagePermissionOverrides,
  dataEntryPermissionOverrides,
  onSaveEmployeePageAccess,
  onSaveEmployeeDataEntryPermissions,
  onClearEmployeePageAccessOverride,
  onClearEmployeeDataEntryPermissionOverride,
}) {
  const navigate = useNavigate()
  const [role, setRole] = useState('harvester')
  const [newRoleName, setNewRoleName] = useState('')
  const [roleStatus, setRoleStatus] = useState('')
  const [createSignIn, setCreateSignIn] = useState(false)
  const [actorPassword, setActorPassword] = useState('')
  const [signInPassword, setSignInPassword] = useState('')
  const [signInConfirm, setSignInConfirm] = useState('')
  const [signInStatus, setSignInStatus] = useState('')
  const canAddEmployees = currentUserDataEntryPermissions.has('employee-add')
  const canManageSignIn = canManageSignInAccounts(currentUser, currentUserDataEntryPermissions)
  const nextWorkNo = useMemo(
    () => (role === 'director' ? nextDirectorWorkNumber(employees) : nextEmployeeWorkNumber(employees)),
    [employees, role],
  )
  const blankEmployee = useMemo(
    () => createBlankEmployeeTemplate(nextWorkNo, role),
    [nextWorkNo, role],
  )

  function handleAddRole() {
    const result = onAddEmployeeRole?.(newRoleName)
    setRoleStatus(result?.message ?? 'Could not add that role.')
    if (result?.ok && result.value) {
      setRole(result.value)
      setNewRoleName('')
    }
  }

  async function handleProfileSubmit(profile) {
    if (!profile.name?.trim() || !canAddEmployees) {
      return
    }
    setSignInStatus('')
    if (canManageSignIn && createSignIn) {
      if (!actorPassword) {
        setSignInStatus('Enter your password to create the sign-in account.')
        return
      }
      if (signInPassword.length < 6) {
        setSignInStatus('Use at least 6 characters for their password.')
        return
      }
      if (signInPassword !== signInConfirm) {
        setSignInStatus('Their passwords do not match.')
        return
      }
    }
    const result = onAddEmployee({
      ...profile,
      role,
      position:
        profile.position ||
        roleOptions.find((option) => option.value === role)?.label ||
        getEmployeeRoleLabel(role),
    })
    const employeeId = result?.employee?.id
    if (!employeeId) {
      return
    }
    if (canManageSignIn && createSignIn) {
      try {
        const created = await createSignInAccountWhenReady({
          actorEmployeeId: currentUser.id,
          actorPassword,
          targetEmployeeId: employeeId,
          newPassword: signInPassword,
          confirmPassword: signInConfirm,
        })
        onSignInGranted?.(employeeId)
        navigate(`/employees/${employeeId}`, {
          state: {
            signInMessage: `Sign-in account created. Username: ${created?.username || buildLoginUsername(profile.name)}`,
          },
        })
        return
      } catch (error) {
        navigate(`/employees/${employeeId}/edit`, {
          state: {
            signInError: `${error.message} The employee was saved. Create the sign-in account here.`,
          },
        })
        return
      }
    }
    navigate(`/employees/${employeeId}`)
  }

  return (
    <section className="panel">
      <h2>Add employee</h2>
      <p>
        <Link to="/attendance">Back to attendance</Link>
      </p>
      {!canAddEmployees && (
        <div className="placeholder">
          You need the &ldquo;Add new employees&rdquo; permission to add employees.
        </div>
      )}

      <div className="card-grid">
        <article className="card">
          <h3>App role</h3>
          <p className="placeholder">
            A new Work No <code>{nextWorkNo}</code> will be assigned automatically. This is also
            the scanner User ID.
          </p>
          <label className="form-grid">
            Role in Mananasi app
            <select
              value={role}
              onChange={(event) => setRole(event.target.value)}
              disabled={!canAddEmployees}
            >
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault()
              handleAddRole()
            }}
          >
            <label>
              New role
              <input
                value={newRoleName}
                onChange={(event) => setNewRoleName(event.target.value)}
                placeholder="Role name"
                disabled={!canAddEmployees}
              />
            </label>
            <div className="record-edit-actions">
              <button type="submit" disabled={!canAddEmployees || !newRoleName.trim()}>
                Add role
              </button>
            </div>
          </form>
          {roleStatus ? <p className="inline-hint">{roleStatus}</p> : null}
          <p className="inline-hint">
            A new role is added to this list and to the attendance register. Page access can be
            granted afterwards. Seasonal and supplementary staff on a new role are paid the general
            factory daily rate.
          </p>
        </article>
        <article className="card">
          <h3>Employee database details</h3>
          <EmployeeProfileEditor
            key={`${nextWorkNo}-${role}`}
            employee={blankEmployee}
            canEdit={canAddEmployees}
            onSubmit={handleProfileSubmit}
            submitLabel="Save employee"
          />
        </article>
        {canManageSignIn ? (
          <article className="card">
            <h3>Sign-in account</h3>
            <label className="check-item">
              <input
                type="checkbox"
                checked={createSignIn}
                onChange={(event) => setCreateSignIn(event.target.checked)}
                disabled={!canAddEmployees}
              />
              <span>Create a sign-in account for this employee</span>
            </label>
            {createSignIn ? (
              <div className="form-grid">
                <p className="inline-hint">
                  The username is their name in lowercase, with spaces as dots. Confirm your own
                  password, then choose theirs. Use at least 6 characters.
                </p>
                <label>
                  Your password
                  <input
                    type="password"
                    value={actorPassword}
                    onChange={(event) => setActorPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </label>
                <label>
                  Their password
                  <input
                    type="password"
                    value={signInPassword}
                    onChange={(event) => setSignInPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </label>
                <label>
                  Confirm their password
                  <input
                    type="password"
                    value={signInConfirm}
                    onChange={(event) => setSignInConfirm(event.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </label>
              </div>
            ) : (
              <p className="inline-hint">
                Leave this off to add the person without a sign-in account. You can create one later
                under Sign-in accounts.
              </p>
            )}
            {signInStatus ? <p className="inline-hint">{signInStatus}</p> : null}
          </article>
        ) : null}
      </div>

      <PageAccessAdminSection
        employees={employees}
        currentUser={currentUser}
        pagePermissionOverrides={pagePermissionOverrides}
        dataEntryPermissionOverrides={dataEntryPermissionOverrides}
        onSaveEmployeePageAccess={onSaveEmployeePageAccess}
        onSaveEmployeeDataEntryPermissions={onSaveEmployeeDataEntryPermissions}
        onClearEmployeePageAccessOverride={onClearEmployeePageAccessOverride}
        onClearEmployeeDataEntryPermissionOverride={onClearEmployeeDataEntryPermissionOverride}
      />
    </section>
  )
}


function EmployeeRecordPage({
  employees,
  customEmployeeRoles = [],
  signInAccounts = [],
  currentUser,
  currentUserDataEntryPermissions,
  dailyWageRates,
  clockedInIds,
  records,
  haulageTrips,
  decorticationAssignments,
  dryingAssignments,
  dryingRecords,
  brushingStockMovements,
  brushingDailyRecords,
  purificationRuns = [],
  cardingShifts = [],
  balingAssignments,
  balingRecords,
  silageRecords,
}) {
  const { employeeId } = useParams()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const employee = employees.find((item) => item.id === employeeId)

  if (!employee) {
    return (
      <section className="panel">
        <h2>Employee record</h2>
        <div className="placeholder">
          Employee not found. <Link to="/attendance">Back to attendance</Link>.
        </div>
      </section>
    )
  }

  const canEditEmployee = currentUserDataEntryPermissions.has('employee-edit')

  const allActivityDates = [
    ...records.map((item) => item.harvestedOn),
    ...haulageTrips.map((item) => item.date),
    ...decorticationAssignments.map((item) => item.date),
    ...dryingAssignments.map((item) => item.date),
    ...dryingRecords.map((item) => item.weighedDate),
    ...brushingStockMovements.map((item) => item.date),
    ...brushingDailyRecords.map((item) => item.date),
    ...purificationRuns.map((item) => item.date),
    ...cardingShifts.map((item) => item.date),
    ...balingAssignments.map((item) => item.date),
    ...balingRecords.map((item) => item.date),
    ...silageRecords.map((item) => item.date),
  ]
    .filter(Boolean)
    .sort()
  const fallbackFrom = allActivityDates[0] ?? new Date().toISOString().slice(0, 10)
  const fallbackTo = allActivityDates[allActivityDates.length - 1] ?? fallbackFrom
  const dateFrom = searchParams.get('from') || fallbackFrom
  const dateTo = searchParams.get('to') || fallbackTo
  const selectedRoleView = searchParams.get('role') || ''
  const isWithinRange = (date) => date >= dateFrom && date <= dateTo

  const harvestAsHarvester = records.filter(
    (item) => item.harvesterId === employee.id && isWithinRange(item.harvestedOn),
  )
  const harvestAsRecorder = records.filter(
    (item) => item.recordedById === employee.id && isWithinRange(item.harvestedOn),
  )
  const haulageAsDriver = haulageTrips.filter(
    (item) => item.driverId === employee.id && isWithinRange(item.date),
  )
  const haulageAsLoader = haulageTrips.filter(
    (item) => item.loaderIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const decorticationAsSupervisor = decorticationAssignments.filter(
    (item) => item.supervisorId === employee.id && isWithinRange(item.date),
  )
  const decorticationAsOperator = decorticationAssignments.filter((item) =>
    item.operatorIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const dryingTeamAssignments = dryingAssignments.filter(
    (item) => item.dryerIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const dryingWeighRecords = dryingRecords.filter(
    (item) => item.dryerId === employee.id && isWithinRange(item.weighedDate),
  )
  const dryingAsDryer = [
    ...dryingTeamAssignments.map((item) => ({
      id: `team-${item.id}`,
      date: item.date,
      batchNumber: 'Team assignment',
    })),
    ...dryingWeighRecords,
  ]
  const dryingAttendanceDays =
    dryingTeamAssignments.length > 0
      ? dryingTeamAssignments.length
      : new Set(dryingWeighRecords.map((item) => item.weighedDate)).size
  const brushingStockAsRecorder = brushingStockMovements.filter(
    (item) => item.recordedById === employee.id && isWithinRange(item.date),
  )
  const brushingAsSupervisor = brushingDailyRecords.filter((item) =>
    item.supervisorIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const brushingAsBrusher = brushingDailyRecords.filter((item) =>
    item.brusherIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const purificationAsSupervisor = purificationRuns.filter(
    (item) => item.supervisorId === employee.id && isWithinRange(item.date),
  )
  const purificationAsOperator = purificationRuns.filter(
    (item) => item.operatorIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const cardingAsSupervisor = cardingShifts
    .filter((item) => item.supervisorId === employee.id && isWithinRange(item.date))
    .map((item) => ({
      ...item,
      sourceStockCode: `CAR${item.fibreLength} · shift ${item.shiftNumber}`,
    }))
  const cardingAsAttendant = cardingShifts
    .filter((item) => item.attendantIds?.includes(employee.id) && isWithinRange(item.date))
    .map((item) => ({
      ...item,
      sourceStockCode: `CAR${item.fibreLength} · shift ${item.shiftNumber}`,
    }))
  const balingAsSupervisor = balingRecords.filter(
    (item) => item.supervisorIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const balingTeamAssignments = balingAssignments.filter(
    (item) => item.balerIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const balingAsBaler = balingRecords.filter(
    (item) => item.balerIds?.includes(employee.id) && isWithinRange(item.date),
  )
  const balingAsBalerWithTeam = [
    ...balingTeamAssignments.map((item) => ({
      id: `team-${item.id}`,
      date: item.date,
      baleCode: 'Team assignment',
      sourceStockCode: '—',
      baleWeightKg: 0,
    })),
    ...balingAsBaler,
  ]
  const balingAttendanceDays =
    balingTeamAssignments.length > 0
      ? balingTeamAssignments.length
      : new Set(balingAsBaler.map((item) => item.date)).size
  const silageAsSupervisor = silageRecords.filter(
    (item) => item.supervisorId === employee.id && isWithinRange(item.date),
  )
  const silageAsOperator = silageRecords.filter(
    (item) => item.operatorIds?.includes(employee.id) && isWithinRange(item.date),
  )

  const totalHarvestedKg = harvestAsHarvester.reduce((sum, item) => sum + (item.kg ?? 0), 0)
  const totalBaledKg = balingAsBaler.reduce((sum, item) => sum + (item.baleWeightKg ?? 0), 0)
  const totalSilageKg = silageAsOperator.reduce((sum, item) => sum + (item.massKg ?? 0), 0)
  const totalDecorticationShifts =
    decorticationAsSupervisor.length +
    decorticationAsOperator.length +
    dryingAttendanceDays
  const roleRows = [
    { key: 'harvest-harvester', area: 'Harvesting', role: 'Harvester', records: harvestAsHarvester.length },
    { key: 'harvest-recorder', area: 'Harvesting', role: 'Supervisor / Recorder', records: harvestAsRecorder.length },
    { key: 'haulage-driver', area: 'Haulage', role: 'Driver', records: haulageAsDriver.length },
    { key: 'haulage-loader', area: 'Haulage', role: 'Loader', records: haulageAsLoader.length },
    { key: 'decortication-supervisor', area: 'Decortication', role: 'Supervisor', records: decorticationAsSupervisor.length },
    { key: 'decortication-operator', area: 'Decortication', role: 'Operator', records: decorticationAsOperator.length },
    { key: 'drying-dryer', area: 'Drying', role: 'Dryer', records: dryingAttendanceDays },
    { key: 'brushing-stock-recorder', area: 'Brushing', role: 'Stock recorder', records: brushingStockAsRecorder.length },
    { key: 'brushing-supervisor', area: 'Brushing', role: 'Supervisor', records: brushingAsSupervisor.length },
    { key: 'brushing-brusher', area: 'Brushing', role: 'Brusher', records: brushingAsBrusher.length },
    { key: 'purification-supervisor', area: 'Purification', role: 'Supervisor', records: purificationAsSupervisor.length },
    { key: 'purification-operator', area: 'Purification', role: 'Operator', records: purificationAsOperator.length },
    { key: 'carding-supervisor', area: 'Carding', role: 'Supervisor', records: cardingAsSupervisor.length },
    { key: 'carding-attendant', area: 'Carding', role: 'Attendant', records: cardingAsAttendant.length },
    { key: 'baling-supervisor', area: 'Baling', role: 'Supervisor', records: balingAsSupervisor.length },
    { key: 'baling-baler', area: 'Baling', role: 'Baler', records: balingAttendanceDays },
    { key: 'silage-supervisor', area: 'Silage', role: 'Supervisor', records: silageAsSupervisor.length },
    { key: 'silage-operator', area: 'Silage', role: 'Operator', records: silageAsOperator.length },
  ]
  const averageHarvestKg =
    harvestAsHarvester.length > 0
      ? Number(
          (
            harvestAsHarvester.reduce((sum, item) => sum + Number(item.kg ?? 0), 0) /
            harvestAsHarvester.length
          ).toFixed(1),
        )
      : 0
  const averageHarvestIncentiveKes =
    harvestAsHarvester.length > 0
      ? Number(
          (
            harvestAsHarvester.reduce((sum, item) => sum + Number(item.incentiveKes ?? 0), 0) /
            harvestAsHarvester.length
          ).toFixed(1),
        )
      : 0
  const recorderDailyRows = Object.values(
    harvestAsRecorder.reduce((map, item) => {
      if (!map[item.harvestedOn]) {
        map[item.harvestedOn] = { date: item.harvestedOn, count: 0, kg: 0, batches: new Set() }
      }
      map[item.harvestedOn].count += 1
      map[item.harvestedOn].kg += item.kg
      map[item.harvestedOn].batches.add(normalizeBatchNumber(item.batchNumber))
      return map
    }, {}),
  ).sort((a, b) => b.date.localeCompare(a.date))
  const averageRecorderEntries =
    recorderDailyRows.length > 0
      ? Number(
          (recorderDailyRows.reduce((sum, row) => sum + row.count, 0) / recorderDailyRows.length).toFixed(1),
        )
      : 0
  const averageRecorderKg =
    recorderDailyRows.length > 0
      ? Number(
          (recorderDailyRows.reduce((sum, row) => sum + row.kg, 0) / recorderDailyRows.length).toFixed(1),
        )
      : 0
  const harvestRankByDateAndHarvester = records.reduce((rankMap, record) => {
    if (!isWithinRange(record.harvestedOn)) {
      return rankMap
    }
    if (!rankMap[record.harvestedOn]) {
      const totalsByHarvester = {}
      records
        .filter((item) => item.harvestedOn === record.harvestedOn)
        .forEach((item) => {
          totalsByHarvester[item.harvesterId] =
            (totalsByHarvester[item.harvesterId] ?? 0) + Number(item.kg ?? 0)
        })
      const ranked = Object.entries(totalsByHarvester)
        .sort((a, b) => b[1] - a[1])
      const ranks = {}
      let currentRank = 1
      let previousTotal = null
      ranked.forEach(([harvesterId, totalKg], index) => {
        if (previousTotal !== null && totalKg < previousTotal) {
          currentRank = index + 1
        }
        ranks[harvesterId] = currentRank
        previousTotal = totalKg
      })
      rankMap[record.harvestedOn] = ranks
    }
    return rankMap
  }, {})
  const averageHarvestRank =
    harvestAsHarvester.length > 0
      ? Number(
          (
            harvestAsHarvester.reduce(
              (sum, item) =>
                sum + Number(harvestRankByDateAndHarvester[item.harvestedOn]?.[item.harvesterId] ?? 0),
              0,
            ) / harvestAsHarvester.length
          ).toFixed(1),
        )
      : 0

  function handleDateFilterSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const from = String(formData.get('from') || fallbackFrom)
    const to = String(formData.get('to') || fallbackTo)
    const nextParams = { from, to }
    if (selectedRoleView) {
      nextParams.role = selectedRoleView
    }
    setSearchParams(nextParams)
  }

  function handleOpenRoleRecord(roleKey) {
    const nextParams = { from: dateFrom, to: dateTo, role: roleKey }
    setSearchParams(nextParams)
    setTimeout(() => {
      const details = document.getElementById('employee-role-record-details')
      if (details) {
        details.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 0)
  }

  function recordsForRoleView(view = selectedRoleView) {
    if (view === 'haulage-driver') return haulageAsDriver
    if (view === 'haulage-loader') return haulageAsLoader
    if (view === 'decortication-supervisor') return decorticationAsSupervisor
    if (view === 'decortication-operator') return decorticationAsOperator
    if (view === 'drying-dryer') return dryingAsDryer
    if (view === 'brushing-stock-recorder') return brushingStockAsRecorder
    if (view === 'brushing-supervisor') return brushingAsSupervisor
    if (view === 'brushing-brusher') return brushingAsBrusher
    if (view === 'purification-supervisor') return purificationAsSupervisor
    if (view === 'purification-operator') return purificationAsOperator
    if (view === 'carding-supervisor') return cardingAsSupervisor
    if (view === 'carding-attendant') return cardingAsAttendant
    if (view === 'baling-supervisor') return balingAsSupervisor
    if (view === 'baling-baler') return balingAsBalerWithTeam
    if (view === 'silage-supervisor') return silageAsSupervisor
    if (view === 'silage-operator') return silageAsOperator
    return []
  }

  function renderRoleDetail() {
    if (selectedRoleView === 'harvest-harvester') {
      return (
        <>
          <h3>Harvesting record: Harvester</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Leaf Mass (kg)</th>
                  <th>Incentive</th>
                  <th>Rank (day)</th>
                  <th>Batch</th>
                  <th>Clock in time</th>
                  <th>Clock out time</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Average</strong></td>
                  <td><strong>{averageHarvestKg}</strong></td>
                  <td><strong>{averageHarvestIncentiveKes}</strong></td>
                  <td><strong>{averageHarvestRank}</strong></td>
                  <td>-</td>
                  <td>-</td>
                  <td>-</td>
                </tr>
                {harvestAsHarvester.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDisplayDate(item.harvestedOn)}</td>
                    <td>{item.kg}</td>
                    <td>{item.incentiveKes}</td>
                    <td>{harvestRankByDateAndHarvester[item.harvestedOn]?.[item.harvesterId] ?? '-'}</td>
                    <td>{normalizeBatchNumber(item.batchNumber)}</td>
                    <td>{item.clockInTime}</td>
                    <td>{item.clockOutTime}</td>
                  </tr>
                ))}
                {harvestAsHarvester.length === 0 && (
                  <tr>
                    <td colSpan="7">No harvesting records for this period.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )
    }
    if (selectedRoleView === 'harvest-recorder') {
      return (
        <>
          <h3>Harvesting record: Supervisor / Recorder</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Records Captured</th>
                  <th>Total KG Captured</th>
                  <th>Batches</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Average</strong></td>
                  <td><strong>{averageRecorderEntries}</strong></td>
                  <td><strong>{averageRecorderKg}</strong></td>
                  <td>-</td>
                </tr>
                {recorderDailyRows.map((row) => (
                    <tr key={row.date}>
                      <td>{formatDisplayDate(row.date)}</td>
                      <td>{row.count}</td>
                      <td>{row.kg}</td>
                      <td>{Array.from(row.batches).join(', ')}</td>
                    </tr>
                  ))}
                {harvestAsRecorder.length === 0 && (
                  <tr>
                    <td colSpan="4">No supervisor recording records for this period.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )
    }
    return (
      <>
        <h3>Role record details</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Context</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Average</strong></td>
                <td>
                  <strong>
                    {(() => {
                      const selectedRecords = recordsForRoleView()
                      const uniqueDays = new Set(
                        selectedRecords.map((item) => item.date ?? item.weighedDate).filter(Boolean),
                      ).size
                      if (selectedRecords.length === 0 || uniqueDays === 0) {
                        return '0 records per day'
                      }
                      return `${Number((selectedRecords.length / uniqueDays).toFixed(1))} records per day`
                    })()}
                  </strong>
                </td>
              </tr>
              {recordsForRoleView().map((item, index) => (
                <tr key={item.id ?? `${selectedRoleView}-${index + 1}`}>
                  <td>{formatDisplayDate(item.date ?? item.weighedDate)}</td>
                  <td>
                    {item.batchNumber
                      ? `Batch ${normalizeBatchNumber(item.batchNumber)}`
                      : item.machine
                        ? `Machine ${item.machine}`
                        : item.sourceStockCode
                          ? `Stock ${item.sourceStockCode}`
                          : item.baleCode
                            ? `Bale ${item.baleCode}`
                            : item.bagCode
                              ? `Bag ${item.bagCode}`
                              : 'Record'}
                  </td>
                </tr>
              ))}
              {(selectedRoleView !== 'harvest-harvester' &&
                selectedRoleView !== 'harvest-recorder' &&
                recordsForRoleView().length === 0 &&
                [
                  'haulage-driver',
                  'haulage-loader',
                  'decortication-supervisor',
                  'decortication-operator',
                  'drying-dryer',
                  'brushing-stock-recorder',
                  'brushing-supervisor',
                  'brushing-brusher',
                  'purification-supervisor',
                  'purification-operator',
                  'carding-supervisor',
                  'carding-attendant',
                  'baling-supervisor',
                  'baling-baler',
                  'silage-supervisor',
                  'silage-operator',
                ].includes(selectedRoleView)) && (
                <tr>
                  <td colSpan="2">No records for this role in the selected period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    )
  }

  return (
    <section className="panel">
      <h2>Employee record</h2>
      <p>
        <Link to="/attendance">Back to attendance</Link>
      </p>
      <p>
        This is a cross-role profile. It includes all assigned work in the selected period,
        even if the employee moved between roles.
      </p>

      <form className="form-grid" onSubmit={handleDateFilterSubmit}>
        <label>
          From
          <input name="from" type="date" defaultValue={dateFrom} min={fallbackFrom} max={fallbackTo} />
        </label>
        <label>
          To
          <input name="to" type="date" defaultValue={dateTo} min={fallbackFrom} max={fallbackTo} />
        </label>
        <button type="submit">Apply Date Filter</button>
      </form>

      <div className="card-grid">
        <article className="card">
          <h3>{employee.name}</h3>
          <p>
            <strong>Work No / scanner ID:</strong> <code>{employee.id}</code>
          </p>
          <p>
            <strong>Role:</strong> {getEmployeeRoleLabel(employee.role, customEmployeeRoles)}
          </p>
          <p>
            <strong>Sign-in:</strong>{' '}
            {employeeCanSignIn(employee, signInAccounts) ? (
              <code>{buildLoginUsername(employee.name)}</code>
            ) : canManageSignInAccounts(currentUser, currentUserDataEntryPermissions) ? (
              <Link to={`/employees/${employee.id}/edit`}>Create a sign-in account</Link>
            ) : (
              'No sign-in account'
            )}
          </p>
          {location.state?.signInMessage ? <p className="inline-hint">{location.state.signInMessage}</p> : null}
          <p>
            <strong>Contract:</strong> {getContractTypeLabel(employee.contractType)}
            {employee.contractType === 'seasonal' && employee.seasonalGrade
              ? ` (${getSeasonalGradeLabel(employee.seasonalGrade)})`
              : ''}
          </p>
          {employee.contractType === 'regular' ? (
            <p>
              <strong>Monthly salary:</strong>{' '}
              {employee.monthlySalaryKes
                ? `KES ${Number(employee.monthlySalaryKes).toLocaleString()}`
                : 'Not set'}
            </p>
          ) : (
            <p>
              <strong>Daily rate:</strong> KES{' '}
              {getEmployeeDailyWageKes(employee, { dailyWageRates }).toLocaleString()}
              {' '}
              (set by current role)
            </p>
          )}
          <p>
            <strong>Status:</strong>{' '}
            <span className={`badge ${clockedInIds.includes(employee.id) ? 'badge-on' : 'badge-off'}`}>
              {clockedInIds.includes(employee.id) ? 'Clocked In' : 'Not Clocked In'}
            </span>
          </p>
          <p>
            <strong>Permissions:</strong> {getEmployeePermissionSummary(employee.role)}
          </p>
          {canEditEmployee && (
            <p>
              <Link to={`/employees/${employee.id}/edit`} className="action-link">
                Edit details
              </Link>
            </p>
          )}
        </article>
        <article className="card">
          <h3>Personal details</h3>
          <p><strong>Date of birth:</strong> {employee.dateOfBirth ? formatDisplayDate(employee.dateOfBirth) : 'Not set'}</p>
          <p><strong>Date of joining:</strong> {employee.dateOfJoining ? formatDisplayDate(employee.dateOfJoining) : 'Not set'}</p>
          <p><strong>Gender:</strong> {formatEmployeeFieldValue(employee.gender)}</p>
          <p><strong>Nationality:</strong> {formatEmployeeFieldValue(employee.nationality)}</p>
          <p><strong>Phone:</strong> {formatEmployeeFieldValue(employee.phone)}</p>
          <p><strong>Email:</strong> {formatEmployeeFieldValue(employee.email)}</p>
        </article>
        <article className="card">
          <h3>Employment & contract</h3>
          <p><strong>Position:</strong> {formatEmployeeFieldValue(employee.position)}</p>
          <p><strong>Department:</strong> {formatEmployeeFieldValue(employee.department)}</p>
          <p><strong>Reporting manager:</strong> {formatEmployeeFieldValue(employee.reportingManager)}</p>
          <p>
            <strong>Contract period:</strong> {formatContractPeriod(employee)}
          </p>
          <p>
            <strong>Annual leave (contract):</strong>{' '}
            {employee.annualLeaveDaysPerYear != null
              ? `${formatLeaveDays(employee.annualLeaveDaysPerYear)} days per year`
              : 'Not set'}
            {getAnnualLeaveEntitlement(employee) != null &&
            !isPermanentContractEnd(employee.contractEndDate)
              ? ` (${formatLeaveDays(getAnnualLeaveEntitlement(employee))} days pro-rata for this contract)`
              : ''}
          </p>
        </article>
        <article className="card">
          <h3>Identification & banking</h3>
          <p><strong>ID number:</strong> {formatEmployeeFieldValue(employee.idNumber)}</p>
          <p><strong>NSSF number:</strong> {formatEmployeeFieldValue(employee.nssfNumber)}</p>
          <p><strong>KRA PIN:</strong> {formatEmployeeFieldValue(employee.pinNumber)}</p>
          <p><strong>Bank:</strong> {formatEmployeeFieldValue(employee.bankName)}</p>
          <p><strong>Bank branch:</strong> {formatEmployeeFieldValue(employee.bankBranch)}</p>
          <p><strong>Account number:</strong> {formatEmployeeFieldValue(employee.bankAccountNumber)}</p>
        </article>
        <article className="card">
          <h3>Qualifications</h3>
          <p><strong>Highest qualification:</strong> {formatEmployeeFieldValue(employee.highestQualification)}</p>
          <p><strong>Relevant qualification:</strong> {formatEmployeeFieldValue(employee.relevantQualification)}</p>
        </article>
        <article className="card">
          <h3>Emergency contact</h3>
          <p><strong>Name:</strong> {formatEmployeeFieldValue(employee.emergencyContactName)}</p>
          <p><strong>Relation:</strong> {formatEmployeeFieldValue(employee.emergencyContactRelation)}</p>
          <p><strong>Phone:</strong> {formatEmployeeFieldValue(employee.emergencyContactNumber)}</p>
        </article>
        <article className="card">
          <h3>Activity totals</h3>
          <p><strong>Harvest entries:</strong> {harvestAsHarvester.length}</p>
          <p><strong>Harvested kg:</strong> {totalHarvestedKg.toLocaleString()}</p>
          <p><strong>Haulage trips:</strong> {haulageAsDriver.length + haulageAsLoader.length}</p>
          <p><strong>Decortication/drying shifts:</strong> {totalDecorticationShifts}</p>
          <p><strong>Bales handled:</strong> {balingAsBaler.length}</p>
          <p><strong>Baled kg:</strong> {totalBaledKg.toLocaleString()}</p>
          <p><strong>Silage bags handled:</strong> {silageAsOperator.length}</p>
          <p><strong>Silage kg:</strong> {totalSilageKg.toLocaleString()}</p>
        </article>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Area</th>
              <th>As role</th>
              <th>Records</th>
              <th>View record</th>
            </tr>
          </thead>
          <tbody>
            {roleRows.map((row) => (
              <tr key={row.key}>
                <td>{row.area}</td>
                <td>{row.role}</td>
                <td>{row.records}</td>
                <td>
                  <button
                    type="button"
                    className="action-link action-link-button"
                    onClick={() => handleOpenRoleRecord(row.key)}
                  >
                    View record
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section id="employee-role-record-details">
        {selectedRoleView ? (
          renderRoleDetail()
        ) : (
          <div className="placeholder">Choose “View record” on a role row to open detailed records.</div>
        )}
      </section>
    </section>
  )
}

function EmployeeProfileEditor({
  employee,
  canEdit,
  onSubmit,
  submitLabel = 'Save employee details',
  canEditRole = false,
  roleValue,
  onRoleChange,
  dailyWageRates,
  roleOptions = employeeRoleOptions,
}) {
  const [permanentContract, setPermanentContract] = useState(() =>
    isPermanentContractEnd(employee.contractEndDate),
  )
  const [contractEndDate, setContractEndDate] = useState(() =>
    isPermanentContractEnd(employee.contractEndDate) ? '' : (employee.contractEndDate ?? ''),
  )

  function handleSubmit(event) {
    event.preventDefault()
    if (!canEdit) {
      return
    }
    onSubmit(parseEmployeeProfileFromForm(new FormData(event.currentTarget)))
  }

  return (
    <form className="form-grid" onSubmit={handleSubmit}>
      <h4>Personal</h4>
      <label>
        Full name
        <input name="profileName" defaultValue={employee.name ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Date of birth
        <input
          name="profileDateOfBirth"
          type="date"
          defaultValue={employee.dateOfBirth ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Date of joining
        <input
          name="profileDateOfJoining"
          type="date"
          defaultValue={employee.dateOfJoining ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Gender
        <input name="profileGender" defaultValue={employee.gender ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Nationality
        <input name="profileNationality" defaultValue={employee.nationality ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Phone number
        <input name="profilePhone" defaultValue={employee.phone ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Email address
        <input
          name="profileEmail"
          type="email"
          defaultValue={employee.email ?? ''}
          disabled={!canEdit}
        />
      </label>

      <h4>Employment & contract</h4>
      <p className="placeholder">
        Work No / scanner User ID: <code>{employee.id}</code>
      </p>
      {canEditRole ? (
        <label>
          App role
          <select
            name="profileRole"
            value={roleValue ?? employee.role ?? 'harvester'}
            onChange={(event) => onRoleChange?.(event.target.value)}
            disabled={!canEdit}
          >
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {formatEmployeeRoleOptionLabel(option.label, employee, option.value, dailyWageRates)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        Position
        <input name="profilePosition" defaultValue={employee.position ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Department
        <input name="profileDepartment" defaultValue={employee.department ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Reporting manager
        <input
          name="profileReportingManager"
          defaultValue={employee.reportingManager ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Contract type
        <select name="contractType" defaultValue={employee.contractType ?? 'regular'} disabled={!canEdit}>
          {CONTRACT_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Seasonal grade
        <select name="seasonalGrade" defaultValue={employee.seasonalGrade ?? ''} disabled={!canEdit}>
          {SEASONAL_GRADE_OPTIONS.map((option) => (
            <option key={option.value || 'none'} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {isWageContractEmployee(employee) ? (
        <p className="inline-hint">
          Daily rate: KES{' '}
          {getEmployeeDailyWageKes(employee, { dailyWageRates }).toLocaleString()} (follows the
          current role; a role change applies from that day)
        </p>
      ) : null}
      <label>
        Monthly salary (KES)
        <input
          name="monthlySalaryKes"
          type="number"
          min="0"
          defaultValue={employee.monthlySalaryKes ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Contract start date
        <input
          name="profileContractStartDate"
          type="date"
          defaultValue={employee.contractStartDate ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Contract end date
        <input
          name="profileContractEndDate"
          type="date"
          value={permanentContract ? '' : contractEndDate}
          onChange={(event) => setContractEndDate(event.target.value)}
          disabled={!canEdit || permanentContract}
        />
      </label>
      <label className="check-item">
        <input
          type="checkbox"
          name="profileContractPermanent"
          checked={permanentContract}
          disabled={!canEdit}
          onChange={(event) => setPermanentContract(event.target.checked)}
        />
        <span>Permanent (no end date)</span>
      </label>
      <label>
        Annual leave days per year
        <input
          name="annualLeaveDaysPerYear"
          type="number"
          min="0"
          step="0.5"
          defaultValue={employee.annualLeaveDaysPerYear ?? ''}
          disabled={!canEdit}
        />
      </label>

      <h4>Identification & banking</h4>
      <label>
        ID number
        <input name="profileIdNumber" defaultValue={employee.idNumber ?? ''} disabled={!canEdit} />
      </label>
      <label>
        NSSF number
        <input name="profileNssfNumber" defaultValue={employee.nssfNumber ?? ''} disabled={!canEdit} />
      </label>
      <label>
        KRA PIN
        <input name="profilePinNumber" defaultValue={employee.pinNumber ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Bank name
        <input name="profileBankName" defaultValue={employee.bankName ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Bank branch
        <input name="profileBankBranch" defaultValue={employee.bankBranch ?? ''} disabled={!canEdit} />
      </label>
      <label>
        Bank account number
        <input
          name="profileBankAccountNumber"
          defaultValue={employee.bankAccountNumber ?? ''}
          disabled={!canEdit}
        />
      </label>

      <h4>Qualifications</h4>
      <label>
        Highest qualification
        <input
          name="profileHighestQualification"
          defaultValue={employee.highestQualification ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Relevant qualification
        <input
          name="profileRelevantQualification"
          defaultValue={employee.relevantQualification ?? ''}
          disabled={!canEdit}
        />
      </label>

      <h4>Emergency contact</h4>
      <label>
        Contact name
        <input
          name="profileEmergencyContactName"
          defaultValue={employee.emergencyContactName ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Relation
        <input
          name="profileEmergencyContactRelation"
          defaultValue={employee.emergencyContactRelation ?? ''}
          disabled={!canEdit}
        />
      </label>
      <label>
        Contact phone
        <input
          name="profileEmergencyContactNumber"
          defaultValue={employee.emergencyContactNumber ?? ''}
          disabled={!canEdit}
        />
      </label>

      {canEdit ? <button type="submit">{submitLabel}</button> : null}
    </form>
  )
}

function EmployeeEditPage({
  employees,
  currentUser,
  currentUserDataEntryPermissions,
  signInAccounts = [],
  pagePermissionOverrides,
  dataEntryPermissionOverrides,
  dailyWageRates,
  roleOptions = employeeRoleOptions,
  onUpdateEmployeeRole,
  onSaveEmployeePageAccess,
  onSaveEmployeeDataEntryPermissions,
  onUpdateEmployeeProfile,
  onSignInGranted,
}) {
  const { employeeId } = useParams()
  const location = useLocation()
  const employee = employees.find((item) => item.id === employeeId)
  const canEditEmployeeProfile = currentUserDataEntryPermissions.has('employee-edit')
  const canManageSignIn = canManageSignInAccounts(currentUser, currentUserDataEntryPermissions)
  const alreadySignsIn = employeeCanSignIn(employee, signInAccounts)
  const [actorPassword, setActorPassword] = useState('')
  const canEditRole = canEditEmployeeRoleForEmployee(currentUserDataEntryPermissions, employee)
  const canEditRoleAndPermissions = currentUser?.role === 'admin'
  const [permissionsSaveNote, setPermissionsSaveNote] = useState('')
  const [detailsSaveNote, setDetailsSaveNote] = useState('')
  const [draftRole, setDraftRole] = useState(employee?.role ?? 'harvester')
  const [selectedPages, setSelectedPages] = useState(() =>
    employee ? new Set(getBasePageListForEditor(employee.id, pagePermissionOverrides, employees)) : new Set(),
  )
  const [selectedDataEntryPermissions, setSelectedDataEntryPermissions] = useState(() =>
    employee
      ? new Set(
          getBaseDataEntryPermissionsForEditor(employee.id, dataEntryPermissionOverrides, employees),
        )
      : new Set(),
  )

  const pagePermissionSyncKey = employee
    ? getPagePermissionSyncKey(employee.id, pagePermissionOverrides, employees)
    : ''
  const dataEntryPermissionSyncKey = employee
    ? getDataEntryPermissionSyncKey(employee.id, dataEntryPermissionOverrides, employees)
    : ''

  useEffect(() => {
    if (!employee) {
      return
    }
    setSelectedPages(new Set(getBasePageListForEditor(employee.id, pagePermissionOverrides, employees)))
  }, [employee?.id, pagePermissionSyncKey, employees, pagePermissionOverrides])

  useEffect(() => {
    if (!employee) {
      return
    }
    setSelectedDataEntryPermissions(
      new Set(
        getBaseDataEntryPermissionsForEditor(employee.id, dataEntryPermissionOverrides, employees),
      ),
    )
  }, [employee?.id, dataEntryPermissionSyncKey, employees, dataEntryPermissionOverrides])

  useEffect(() => {
    setDraftRole(employee?.role ?? 'harvester')
  }, [employee?.id, employee?.role])

  if (!employee) {
    return (
      <section className="panel">
        <h2>Edit employee</h2>
        <div className="placeholder">
          Employee not found. <Link to="/attendance">Back to attendance</Link>.
        </div>
      </section>
    )
  }

  function togglePagePermission(pageId) {
    if (!canEditRoleAndPermissions || pageId === 'dashboard') {
      return
    }
    setSelectedPages((prev) => {
      const next = new Set(prev)
      if (next.has(pageId)) {
        next.delete(pageId)
      } else {
        next.add(pageId)
      }
      next.add('dashboard')
      return next
    })
  }

  function handleSaveRoleAndPermissions(event) {
    event.preventDefault()
    if (!canEditRole) {
      return
    }
    const result = onUpdateEmployeeRole(employee.id, draftRole)
    if (canEditRoleAndPermissions) {
      onSaveEmployeePageAccess(employee.id, [...selectedPages])
      onSaveEmployeeDataEntryPermissions(employee.id, [...selectedDataEntryPermissions])
      setPermissionsSaveNote(
        result?.ok === false
          ? result.message
          : `${result?.message ? `${result.message} ` : ''}Page access saved. Ask this person to sign out and back in to pick up new access.`,
      )
    } else {
      setPermissionsSaveNote(result?.message || 'Role saved.')
    }
  }

  function handleSaveEmployeeDetails(profile) {
    const { role: _ignoredRole, ...details } = profile
    const detailsResult = onUpdateEmployeeProfile(employee.id, details)
    const roleResult = canEditRole ? onUpdateEmployeeRole(employee.id, draftRole) : null
    const saved = [detailsResult?.message, roleResult?.message].filter(Boolean)
    setDetailsSaveNote(saved.join(' ') || 'Saved.')
  }

  function toggleDataEntryPermission(permissionId) {
    if (!canEditRoleAndPermissions) {
      return
    }
    setSelectedDataEntryPermissions((prev) => {
      const next = new Set(prev)
      if (next.has(permissionId)) {
        next.delete(permissionId)
      } else {
        next.add(permissionId)
      }
      return next
    })
  }

  return (
    <section className="panel">
      <h2>Edit employee</h2>
      <p>
        <Link to={`/employees/${employee.id}`} className="action-link">
          Back to details
        </Link>
      </p>

      <div className="card-grid">
        <article className="card">
          <h3>Role and page permissions</h3>
          {!canEditRole && (
            <p className="placeholder">
              You do not have permission to edit this employee&apos;s role. Seasonal and
              supplementary roles need the seasonal role-edit permission; permanent employees need
              the all-employees role-edit permission.
            </p>
          )}
          {!canEditRoleAndPermissions && canEditRole && (
            <p className="placeholder">Only Admin can edit page and data-entry permissions.</p>
          )}
          {canEditRoleAndPermissions ? (
            <p className="inline-hint">
              Haulage needs the Haulage page plus Haulage trip creation and/or mileage permissions.
            </p>
          ) : null}
          <form className="form-grid" onSubmit={handleSaveRoleAndPermissions}>
            <label>
              Role
              <select
                name="employeeRole"
                value={draftRole}
                disabled={!canEditRole}
                onChange={(event) => setDraftRole(event.target.value)}
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {formatEmployeeRoleOptionLabel(option.label, employee, option.value, dailyWageRates)}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="page-access-checkboxes">
              <legend>Visible pages</legend>
              {PAGE_ACCESS_IDS.map((pageId) => (
                <label key={pageId} className="check-item">
                  <input
                    type="checkbox"
                    checked={selectedPages.has(pageId)}
                    disabled={!canEditRoleAndPermissions || pageId === 'dashboard'}
                    onChange={() => togglePagePermission(pageId)}
                  />
                  <span>
                    {PAGE_ACCESS_LABELS[pageId] ?? pageId}
                    {pageId === 'dashboard' ? ' (always on)' : ''}
                  </span>
                </label>
              ))}
            </fieldset>
            <fieldset className="page-access-checkboxes">
              <legend>Data entry permissions</legend>
              {DATA_ENTRY_PERMISSION_IDS.map((permissionId) => (
                <label key={permissionId} className="check-item">
                  <input
                    type="checkbox"
                    checked={selectedDataEntryPermissions.has(permissionId)}
                    disabled={!canEditRoleAndPermissions}
                    onChange={() => toggleDataEntryPermission(permissionId)}
                  />
                  <span>{DATA_ENTRY_PERMISSION_LABELS[permissionId] ?? permissionId}</span>
                </label>
              ))}
            </fieldset>
            {canEditRole && (
              <button type="submit">
                {canEditRoleAndPermissions ? 'Save role and permissions' : 'Save role'}
              </button>
            )}
          </form>
          {permissionsSaveNote ? <p className="inline-hint">{permissionsSaveNote}</p> : null}
        </article>
        {canManageSignIn ? (
          <article className="card">
            <h3>Sign-in account</h3>
            {location.state?.signInError ? (
              <p className="placeholder">{location.state.signInError}</p>
            ) : null}
            {alreadySignsIn ? (
              <p>
                Username: <code>{buildLoginUsername(employee.name)}</code>. Change the password from{' '}
                <Link to="/admin/sign-in-accounts">Sign-in accounts</Link>.
              </p>
            ) : (
              <CreateSignInAccountForm
                employees={[employee]}
                actorEmployeeId={currentUser.id}
                actorPassword={actorPassword}
                onActorPasswordChange={setActorPassword}
                presetEmployeeId={employee.id}
                onCreated={(id) => onSignInGranted?.(id)}
              />
            )}
          </article>
        ) : null}
        <article className="card">
          <h3>Employee database details</h3>
          {!canEditEmployeeProfile && (
            <p className="placeholder">Only Admin or Harvesting Manager can edit these fields.</p>
          )}
          <EmployeeProfileEditor
            key={employee.id}
            employee={employee}
            canEdit={canEditEmployeeProfile}
            canEditRole={canEditRole}
            roleValue={draftRole}
            onRoleChange={setDraftRole}
            dailyWageRates={dailyWageRates}
            roleOptions={roleOptions}
            onSubmit={handleSaveEmployeeDetails}
          />
          {detailsSaveNote ? <p className="inline-hint">{detailsSaveNote}</p> : null}
        </article>
      </div>
    </section>
  )
}

function HarvestWeightEntryPage({
  employees,
  currentUser,
  currentUserDataEntryPermissions,
  clockedInIds,
  activeBatchNumber,
  onSubmitRecord,
}) {
  const [selectedHarvesterId, setSelectedHarvesterId] = useState('')
  const [currentBundleWeight, setCurrentBundleWeight] = useState('')
  const [pendingBundleWeights, setPendingBundleWeights] = useState([])
  const [entryStatus, setEntryStatus] = useState('')

  const canEnterHarvestData = currentUserDataEntryPermissions.has('harvesting-entry')
  const availableHarvesters = employees
    .filter((employee) => {
      if (employee.role !== 'harvester') {
        return false
      }
      if (!clockedInIds.includes(employee.id)) {
        return false
      }
      return true
    })
    .sort(compareEmployeesByName)

  const runningTotal = Number(
    pendingBundleWeights.reduce((sum, weight) => sum + weight, 0).toFixed(1),
  )

  function resetEntry(keepHarvester = false) {
    if (!keepHarvester) {
      setSelectedHarvesterId('')
    }
    setCurrentBundleWeight('')
    setPendingBundleWeights([])
  }

  function handleAddBundleWeight() {
    const weight = Number(currentBundleWeight)
    if (Number.isNaN(weight) || weight <= 0) {
      setEntryStatus('Enter a valid positive bundle weight before adding another bundle.')
      return
    }
    setPendingBundleWeights((prev) => [...prev, Number(weight.toFixed(1))])
    setCurrentBundleWeight('')
    setEntryStatus('')
  }

  function handleUndoLastBundle() {
    setPendingBundleWeights((prev) => prev.slice(0, -1))
    setEntryStatus('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!canEnterHarvestData || !currentUser) {
      setEntryStatus('You do not have permission to record harvest weights.')
      return
    }
    if (!selectedHarvesterId) {
      setEntryStatus('Select a clocked-in harvester first.')
      return
    }
    const typedWeight = Number(currentBundleWeight)
    const bundleWeights =
      !Number.isNaN(typedWeight) && typedWeight > 0
        ? [...pendingBundleWeights, Number(typedWeight.toFixed(1))]
        : [...pendingBundleWeights]
    if (bundleWeights.length === 0) {
      setEntryStatus('Add at least one valid bundle weight before saving.')
      return
    }
    onSubmitRecord(selectedHarvesterId, bundleWeights, currentUser.id)
    const totalKg = Number(bundleWeights.reduce((sum, weight) => sum + weight, 0).toFixed(1))
    const harvesterName =
      employees.find((employee) => employee.id === selectedHarvesterId)?.name ?? 'Harvester'
    resetEntry(true)
    setEntryStatus(
      `Saved ${totalKg} kg for ${harvesterName} (${bundleWeights.length} bundle${bundleWeights.length === 1 ? '' : 's'}).`,
    )
  }

  return (
    <section className="panel harvest-entry-page">
      <h2>Record Harvest Weights</h2>
      <p className="harvest-entry-lead">
        Weigh each bundle individually. The app adds them up for you.
      </p>
      <p className="harvest-entry-batch">
        Active batch: <strong>{normalizeBatchNumber(activeBatchNumber)}</strong>
      </p>

      {!currentUser && (
        <div className="placeholder">Sign in to record harvest weights.</div>
      )}

      {currentUser && !canEnterHarvestData && (
        <div className="placeholder">
          Only harvesting supervisors and managers can record harvest weights.
        </div>
      )}

      {currentUser && canEnterHarvestData && (
        <form className="harvest-entry-form" onSubmit={handleSubmit}>
          <label className="harvest-entry-field">
            Harvester
            <select
              value={selectedHarvesterId}
              onChange={(event) => {
                setSelectedHarvesterId(event.target.value)
                setEntryStatus('')
              }}
            >
              <option value="">Select harvester</option>
              {availableHarvesters.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name} ({employee.id})
                </option>
              ))}
            </select>
          </label>

          {availableHarvesters.length === 0 && (
            <div className="placeholder">
              No harvesters are clocked in right now. Ask harvesters to clock in at the scanner
              first.
            </div>
          )}

          <label className="harvest-entry-field">
            Bundle weight (kg)
            <input
              type="number"
              inputMode="decimal"
              min="0.1"
              step="0.1"
              value={currentBundleWeight}
              onChange={(event) => setCurrentBundleWeight(event.target.value)}
              placeholder="e.g. 12.5"
              disabled={!selectedHarvesterId}
            />
          </label>

          <div className="harvest-entry-actions">
            <button
              type="button"
              className="harvest-entry-button-secondary"
              onClick={handleAddBundleWeight}
              disabled={!selectedHarvesterId}
            >
              Add bundle
            </button>
            <button
              type="button"
              className="harvest-entry-button-secondary"
              onClick={handleUndoLastBundle}
              disabled={pendingBundleWeights.length === 0}
            >
              Undo last
            </button>
          </div>

          <div className="harvest-entry-total" aria-live="polite">
            <span className="harvest-entry-total-label">Total so far</span>
            <span className="harvest-entry-total-value">{runningTotal} kg</span>
            <span className="harvest-entry-total-meta">
              {pendingBundleWeights.length} bundle{pendingBundleWeights.length === 1 ? '' : 's'}
            </span>
          </div>

          {pendingBundleWeights.length > 0 && (
            <ul className="harvest-entry-bundle-list">
              {pendingBundleWeights.map((weight, index) => (
                <li key={`${index}-${weight}`}>
                  Bundle {index + 1}: {weight} kg
                </li>
              ))}
            </ul>
          )}

          <button
            type="submit"
            className="harvest-entry-button-primary"
            disabled={!selectedHarvesterId}
          >
            Save harvest
          </button>
        </form>
      )}

      {entryStatus && <div className="harvest-entry-status">{entryStatus}</div>}

      <Link className="action-link harvest-entry-back" to="/activities/harvesting">
        Back to harvesting summary
      </Link>
    </section>
  )
}

function HarvestingPage({
  employees,
  currentUser,
  currentUserDataEntryPermissions,
  records,
  compensationRules,
  onSaveCompensationRules,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  activeBatchNumber,
  onSetActiveBatchNumber,
}) {
  const [showBatchAssignment, setShowBatchAssignment] = useState(false)
  const [showCompensationSettings, setShowCompensationSettings] = useState(false)
  const [showSupervisors, setShowSupervisors] = useState(false)
  const [showHarvestingSummary, setShowHarvestingSummary] = useState(false)
  const [showHarvesters, setShowHarvesters] = useState(false)
  const dateBounds = useMemo(() => {
    if (records.length === 0) {
      const today = new Date().toISOString().slice(0, 10)
      return { min: today, max: today }
    }
    const dates = records.map((record) => record.harvestedOn)
    return {
      min: [...dates].sort()[0],
      max: [...dates].sort().at(-1),
    }
  }, [records])

  const [incentiveRateInput, setIncentiveRateInput] = useState(
    String(compensationRules.incentiveRateKesPerKg),
  )
  const [batchStartYearInput, setBatchStartYearInput] = useState('2025')
  const [batchFieldInput, setBatchFieldInput] = useState('006')

  useEffect(() => {
    setIncentiveRateInput(String(compensationRules.incentiveRateKesPerKg))
  }, [compensationRules])

  const isAdmin = currentUser?.role === 'admin'
  const canManageBatch = currentUserDataEntryPermissions.has('harvesting-batch')
  const canManageCompensation = currentUserDataEntryPermissions.has('harvesting-compensation')
  const canViewHarvestingSections =
    isAdmin ||
    currentUser?.role === 'harvesting-manager' ||
    currentUser?.role === 'harvesting-supervisor'
  const canEnterHarvestData = currentUserDataEntryPermissions.has('harvesting-entry')
  const supervisors = employees
    .filter((employee) => employee.role === 'harvesting-supervisor')
    .sort(compareEmployeesByName)
  const availableBatches = useMemo(() => {
    const active = activeBatchNumber ? normalizeBatchNumber(activeBatchNumber) : ''
    const batches = new Set(
      [active, ...records.map((record) => normalizeBatchNumber(record.batchNumber))].filter(
        Boolean,
      ),
    )
    const sorted = Array.from(batches).sort()
    if (active && batches.has(active)) {
      return [active, ...sorted.filter((batch) => batch !== active)]
    }
    return sorted
  }, [activeBatchNumber, records])
  const filteredRecords =
    selectedBatchFilter === 'all'
      ? records.filter((record) => record.harvestedOn >= dateFrom && record.harvestedOn <= dateTo)
      : records.filter(
          (record) => normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
        )
  const dateSpanDays = getInclusiveDays(dateFrom, dateTo)
  const totalKg = filteredRecords.reduce((sum, record) => sum + record.kg, 0)
  const effectiveDays =
    selectedBatchFilter === 'all'
      ? dateSpanDays
      : Math.max(1, new Set(filteredRecords.map((record) => record.harvestedOn)).size)
  const averageKgPerDay = Math.round(totalKg / effectiveDays)
  const distinctHarvesters = new Set(filteredRecords.map((record) => record.harvesterId)).size
  const averageKgPerHarvesterPerDay =
    distinctHarvesters > 0 ? Math.round(totalKg / (distinctHarvesters * effectiveDays)) : 0

  function handleCompensationSubmit(event) {
    event.preventDefault()
    if (!canManageCompensation) {
      return
    }
    const incentiveRateKesPerKg = Number(incentiveRateInput)
    if (Number.isNaN(incentiveRateKesPerKg)) {
      return
    }
    if (incentiveRateKesPerKg < 0) {
      return
    }
    onSaveCompensationRules({
      incentiveRateKesPerKg,
      incentiveThresholdKg: compensationRules.incentiveThresholdKg,
    })
  }

  function handleBatchSubmit(event) {
    event.preventDefault()
    if (!canManageBatch) {
      return
    }
    const year = Number(batchStartYearInput)
    const field = Number(batchFieldInput)
    if (Number.isNaN(year) || Number.isNaN(field)) {
      return
    }
    if (year < 2000 || year > 2100 || field < 1 || field > 999) {
      return
    }
    onSetActiveBatchNumber(buildBatchNumber(year, field))
  }

  const supervisorsSummary = supervisors.map((supervisor) => {
    const supervisorRecords = filteredRecords.filter(
      (record) => record.recordedById === supervisor.id,
    )
    const dailySummary = Object.values(
      supervisorRecords.reduce((summary, record) => {
        if (!summary[record.harvestedOn]) {
          summary[record.harvestedOn] = {
            harvestedOn: record.harvestedOn,
            supervisorDailyWageKes: record.supervisorDailyWageKes ?? 0,
          }
        }
        return summary
      }, {}),
    )
    const daysWorked = dailySummary.length
    const remuneration = dailySummary.reduce(
      (sum, day) => sum + (day.supervisorDailyWageKes ?? 0),
      0,
    )
    return {
      supervisorId: supervisor.id,
      supervisorName: supervisor.name,
      daysWorked,
      remuneration,
    }
  })

  const harvestersSummary = Object.values(
    filteredRecords.reduce((summary, record) => {
      if (!summary[record.harvesterId]) {
        summary[record.harvesterId] = {
          harvesterId: record.harvesterId,
          name: record.harvesterName,
          daysWorkedSet: new Set(),
          leafMassKg: 0,
          basicWage: 0,
          incentive: 0,
        }
      }
      summary[record.harvesterId].daysWorkedSet.add(record.harvestedOn)
      summary[record.harvesterId].leafMassKg += record.kg
      summary[record.harvesterId].basicWage += Number(record.baseWageKes) || 0
      summary[record.harvesterId].incentive += Number(record.incentiveKes) || 0
      return summary
    }, {}),
  )
    .map((item) => {
      const daysWorked = item.daysWorkedSet.size
      return {
        harvesterId: item.harvesterId,
        name: item.name,
        daysWorked,
        leafMassKg: item.leafMassKg,
        basicWage: item.basicWage,
        incentive: item.incentive,
        averageLeafMassPerDay: daysWorked > 0 ? Math.round(item.leafMassKg / daysWorked) : 0,
      }
    })
    .sort(compareEmployeesByName)
  const summaryPeriodFrom =
    selectedBatchFilter === 'all'
      ? dateFrom
      : (filteredRecords.map((record) => record.harvestedOn).sort()[0] ?? dateFrom)
  const summaryPeriodTo =
    selectedBatchFilter === 'all'
      ? dateTo
      : (filteredRecords.map((record) => record.harvestedOn).sort().at(-1) ?? dateTo)
  const monSatWorkDaysInPeriod = countMondaySaturdayWorkDays(summaryPeriodFrom, summaryPeriodTo)
  const harvestingSummaryAverages =
    harvestersSummary.length > 0
      ? {
          daysWorked: Math.round(
            harvestersSummary.reduce((sum, item) => sum + item.daysWorked, 0) /
              harvestersSummary.length,
          ),
          totalKg: Math.round(
            harvestersSummary.reduce((sum, item) => sum + item.leafMassKg, 0) /
              harvestersSummary.length,
          ),
          averageKgPerDay: Math.round(
            harvestersSummary.reduce((sum, item) => sum + item.averageLeafMassPerDay, 0) /
              harvestersSummary.length,
          ),
        }
      : null

  return (
    <section className="panel">
      <h2>Harvesting</h2>
      <p>
        Date-filtered harvesting summary with supervisor remuneration and harvester output
        analytics.
      </p>

      <h3>Date Filter</h3>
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
            min={dateBounds.min}
            max={dateBounds.max}
            value={dateFrom}
            onChange={(event) => onDateFromChange(event.target.value)}
            disabled={selectedBatchFilter !== 'all'}
          />
        </label>
        <label>
          To
          <input
            type="date"
            min={dateBounds.min}
            max={dateBounds.max}
            value={dateTo}
            onChange={(event) => onDateToChange(event.target.value)}
            disabled={selectedBatchFilter !== 'all'}
          />
        </label>
      </div>
      {selectedBatchFilter !== 'all' && (
        <div className="placeholder">
          Batch filter is active. Date filter is ignored until you switch back to `Date
          filtered records`.
        </div>
      )}

      <h3>
        Summary{' '}
        {selectedBatchFilter === 'all'
          ? `(${formatDisplayDate(dateFrom)} - ${formatDisplayDate(dateTo)})`
          : `(Batch ${selectedBatchFilter})`}
      </h3>
      <div className="kpi-grid">
        <article className="card">
          <h3>Total kg of leaves harvested</h3>
          <p>{totalKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average kg of leaves per day</h3>
          <p>{averageKgPerDay.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average kg per harvester per day</h3>
          <p>{averageKgPerHarvesterPerDay.toLocaleString()} kg</p>
        </article>
      </div>

      <div className="rules-box">
        <strong>Pay Rule:</strong> Harvesters are paid the harvesting daily rate, plus KES{' '}
        {compensationRules.incentiveRateKesPerKg} per kg above{' '}
        {compensationRules.incentiveThresholdKg} kg. Supervisors are paid the supervisor daily rate
        for each day worked. A role change applies from that day.
      </div>
      <div className="rules-box">
        <strong>Active Batch Number:</strong>{' '}
        {activeBatchNumber ? normalizeBatchNumber(activeBatchNumber) : 'Not set'}
        {!canManageBatch ? (
          <>
            {' '}
            — an administrator can grant{' '}
            <strong>Change active harvesting batch number</strong> under Data entry permissions on
            the employee edit page or Sign-in accounts.
          </>
        ) : null}
      </div>

      <CollapsibleSection
        sectionId="batch"
        title="Batch Assignment"
        isOpen={showBatchAssignment}
        onToggle={() => setShowBatchAssignment((prev) => !prev)}
        canExpand={canManageBatch}
        deniedMessage="You need the “Change active harvesting batch number” permission. An administrator can grant it under Data entry permissions on the employee edit page or Sign-in accounts."
      >
        <form className="form-grid" onSubmit={handleBatchSubmit}>
          <label>
            Start Year
            <input
              type="number"
              min="2000"
              max="2100"
              value={batchStartYearInput}
              onChange={(event) => setBatchStartYearInput(event.target.value)}
              disabled={!canManageBatch}
            />
          </label>
          <label>
            Field Number
            <input
              type="number"
              min="1"
              max="999"
              value={batchFieldInput}
              onChange={(event) => setBatchFieldInput(event.target.value)}
              disabled={!canManageBatch}
            />
          </label>
          <button type="submit" disabled={!canManageBatch}>
            Set Active Batch
          </button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="compensation"
        title="Compensation Settings"
        isOpen={showCompensationSettings}
        onToggle={() => setShowCompensationSettings((prev) => !prev)}
        canExpand={canManageCompensation}
        deniedMessage="You do not have compensation settings permission."
      >
        <form className="form-grid" onSubmit={handleCompensationSubmit}>
          <label>
            Incentive (KES per kg above {compensationRules.incentiveThresholdKg} kg)
            <input
              type="number"
              min="0"
              value={incentiveRateInput}
              onChange={(event) => setIncentiveRateInput(event.target.value)}
              disabled={!canManageCompensation}
            />
          </label>
          <button type="submit" disabled={!canManageCompensation}>
            Save incentive rule
          </button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="supervisors"
        title="Harvesting Supervisors"
        isOpen={showSupervisors}
        onToggle={() => setShowSupervisors((prev) => !prev)}
        canExpand={canViewHarvestingSections}
        deniedMessage="Only Admin, Harvesting Manager, or Harvesting Supervisor can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Supervisor Name</th>
              <th>Batch</th>
                <th>Days Worked</th>
                <th>Remuneration</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {supervisorsSummary.map((item) => (
                <tr key={item.supervisorId}>
                  <td>{item.supervisorName}</td>
                  <td>{selectedBatchFilter === 'all' ? 'Multiple' : selectedBatchFilter}</td>
                  <td>{item.daysWorked}</td>
                  <td>KES {item.remuneration.toLocaleString()}</td>
                  <td>
                    <Link
                      className="action-link"
                      to={`/activities/harvesting/records/${item.supervisorId}?from=${dateFrom}&to=${dateTo}&batch=${selectedBatchFilter}`}
                    >
                      View Record
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="summary"
        title="Harvesting Summary"
        isOpen={showHarvestingSummary}
        onToggle={() => setShowHarvestingSummary((prev) => !prev)}
        canExpand={canViewHarvestingSections}
        deniedMessage="Only Admin, Harvesting Manager, or Harvesting Supervisor can open this section."
      >
        <p className="harvesting-summary-period">
          Period: {formatDisplayDate(summaryPeriodFrom)} – {formatDisplayDate(summaryPeriodTo)}
          {selectedBatchFilter !== 'all' ? ` | Batch ${selectedBatchFilter}` : ''}
        </p>
        <div className="table-wrap">
          <table className="harvesting-summary-table">
            <thead>
              <tr>
                <th colSpan="2">Work days in period</th>
                <th colSpan="2">
                  Number of work days (Monday–Saturday) in the defined period:{' '}
                  {monSatWorkDaysInPeriod}
                </th>
              </tr>
              <tr>
                <th>Harvester</th>
                <th>Days worked</th>
                <th>Total kg</th>
                <th>Average kg per day</th>
              </tr>
            </thead>
            <tbody>
              {harvestersSummary.length === 0 && (
                <tr>
                  <td colSpan="4">No harvesters worked during this period.</td>
                </tr>
              )}
              {harvestersSummary.map((item) => (
                <tr key={item.harvesterId}>
                  <td>
                    <span className="harvesting-summary-name">{item.name}</span>{' '}
                    <Link
                      className="harvesting-day-record-link"
                      to={`/activities/harvesting/records/${item.harvesterId}?from=${summaryPeriodFrom}&to=${summaryPeriodTo}&batch=${selectedBatchFilter}`}
                    >
                      Day record
                    </Link>
                  </td>
                  <td>{item.daysWorked}</td>
                  <td>{item.leafMassKg.toLocaleString()}</td>
                  <td>{item.averageLeafMassPerDay.toLocaleString()}</td>
                </tr>
              ))}
              {harvestingSummaryAverages && (
                <tr className="harvesting-summary-averages">
                  <td>
                    <strong>Averages</strong>
                  </td>
                  <td>{harvestingSummaryAverages.daysWorked.toLocaleString()}</td>
                  <td>{harvestingSummaryAverages.totalKg.toLocaleString()}</td>
                  <td>{harvestingSummaryAverages.averageKgPerDay.toLocaleString()}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="harvesters"
        title="Harvesters"
        isOpen={showHarvesters}
        onToggle={() => setShowHarvesters((prev) => !prev)}
        canExpand={canViewHarvestingSections}
        deniedMessage="Only Admin, Harvesting Manager, or Harvesting Supervisor can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
              <th>Batch</th>
                <th>Days Worked</th>
                <th>Leaf Mass (kg)</th>
                <th>Basic Wage</th>
                <th>Incentive</th>
                <th>Average Leaf Mass Per Day</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {harvestersSummary.map((item) => (
                <tr key={item.harvesterId}>
                  <td>{item.name}</td>
                  <td>{selectedBatchFilter === 'all' ? 'Multiple' : selectedBatchFilter}</td>
                  <td>{item.daysWorked}</td>
                  <td>{item.leafMassKg.toLocaleString()}</td>
                  <td>KES {item.basicWage.toLocaleString()}</td>
                  <td>KES {item.incentive.toLocaleString()}</td>
                  <td>{item.averageLeafMassPerDay.toLocaleString()} kg</td>
                  <td>
                    <Link
                      className="action-link"
                      to={`/activities/harvesting/records/${item.harvesterId}?from=${dateFrom}&to=${dateTo}&batch=${selectedBatchFilter}`}
                    >
                      View Record
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      {canEnterHarvestData && (
        <div className="harvest-entry-promo">
          <p>Supervisors record leaf mass on a separate mobile-friendly screen — one bundle at a time.</p>
          <Link className="harvest-entry-promo-link" to="/activities/harvesting/entry">
            Open harvest weight entry
          </Link>
        </div>
      )}
    </section>
  )
}

function HarvestingDailyPage({ employees, records }) {
  const { date } = useParams()
  const [searchParams] = useSearchParams()
  const selectedBatch = searchParams.get('batch') || 'all'
  const dayRecords = records.filter(
    (record) =>
      record.harvestedOn === date &&
      (selectedBatch === 'all'
        ? true
        : normalizeBatchNumber(record.batchNumber) === selectedBatch),
  )
  const sortedDayRecords = [...dayRecords].sort((a, b) =>
    b.harvesterName.localeCompare(a.harvesterName),
  )
  const supervisorMap = employees.reduce((map, employee) => {
    map[employee.id] = employee
    return map
  }, {})
  const harvestersPresent = new Set(dayRecords.map((record) => record.harvesterId)).size
  const supervisorsPresent = new Set(dayRecords.map((record) => record.recordedById)).size
  const totalLeafMass = dayRecords.reduce((sum, record) => sum + record.kg, 0)
  const averagePerHarvester = harvestersPresent > 0 ? Math.round(totalLeafMass / harvestersPresent) : 0

  return (
    <section className="panel">
      <h2>Leaf Mass Detail - {formatDisplayDate(date)}</h2>
      {selectedBatch !== 'all' && <p>Batch: {selectedBatch}</p>}
      <div className="kpi-grid">
        <article className="card">
          <h3>Harvesters present</h3>
          <p>{harvestersPresent}</p>
        </article>
        <article className="card">
          <h3>Supervisors present</h3>
          <p>{supervisorsPresent}</p>
        </article>
        <article className="card">
          <h3>Total leaf mass</h3>
          <p>{totalLeafMass.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average per harvester</h3>
          <p>{averagePerHarvester.toLocaleString()} kg</p>
        </article>
      </div>
      <Link className="action-link" to="/activities/harvesting">
        Back to Harvesting Summary
      </Link>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Harvester</th>
              <th>Bundles</th>
              <th>Leaf Mass (kg)</th>
              <th>Incentive</th>
              <th>Supervisor</th>
              <th>Batch</th>
              <th>Clock In</th>
              <th>Clock Out</th>
            </tr>
          </thead>
          <tbody>
            {sortedDayRecords.length === 0 && (
              <tr>
                <td colSpan="8">No records for this date.</td>
              </tr>
            )}
            {sortedDayRecords.map((record) => (
              <tr key={record.id}>
                <td>{record.harvesterName}</td>
                <td>{record.bundleWeights?.length ?? '—'}</td>
                <td>{record.kg}</td>
                <td>{record.incentiveKes}</td>
                <td>{supervisorMap[record.recordedById]?.name ?? record.recordedByName}</td>
                <td>{normalizeBatchNumber(record.batchNumber)}</td>
                <td>{record.clockInTime}</td>
                <td>{record.clockOutTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function getDecorticationStaffingWarnings(supervisorId, operatorCount) {
  const warnings = []
  if (!supervisorId) {
    warnings.push('No supervisor selected (standard is 1 supervisor per shift).')
  }
  if (operatorCount !== 7) {
    warnings.push(
      `${operatorCount} operator${operatorCount === 1 ? '' : 's'} selected (standard is 7 operators per shift).`,
    )
  }
  return warnings
}

function getDecorticationMachineEfficiency(record, driedFibreKg = 0) {
  const leafInputKg = record.leafInputKg ?? 0
  if (leafInputKg <= 0 || driedFibreKg <= 0) {
    return null
  }
  return Number(((driedFibreKg / leafInputKg) * 100).toFixed(2))
}

function DecorticationPage({
  currentUser,
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  decorticationAssignments,
  decorticationRecords,
  dryingRecords,
  onCreateDecorticationShift,
  onUpdateDecorticationRecord,
  onDeleteDecorticationRecord,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const { openSection } = usePageSection()
  const [showAssignment, setShowAssignment] = useState(false)
  const [showProductionRecords, setShowProductionRecords] = useState(false)
  const [showMachineSummary, setShowMachineSummary] = useState(false)
  const [showAttendanceSummary, setShowAttendanceSummary] = useState(false)
  const canManageDecortication = currentUserDataEntryPermissions.has('decortication-entry')
  const canViewDecortication =
    canManageDecortication || currentUser?.role === 'decortication-supervisor'
  const machines = ['D2', 'D3', 'D4']
  const [machine, setMachine] = useState('D2')
  const [shiftDate, setShiftDate] = useState(dateTo)
  const [shiftNumber, setShiftNumber] = useState('1')
  const [batchNumber, setBatchNumber] = useState(availableBatches[0] ?? '')
  const [supervisorId, setSupervisorId] = useState('')
  const [selectedOperatorIds, setSelectedOperatorIds] = useState([])
  const [editingRecordId, setEditingRecordId] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editMachine, setEditMachine] = useState('D2')
  const [editShiftNumber, setEditShiftNumber] = useState('1')
  const [editBatchNumber, setEditBatchNumber] = useState('')
  const [editSupervisorId, setEditSupervisorId] = useState('')
  const [editOperatorIds, setEditOperatorIds] = useState([])
  const [editWaterM3, setEditWaterM3] = useState('')
  const [editRuntimeHours, setEditRuntimeHours] = useState('')
  const [editLeafInputKg, setEditLeafInputKg] = useState('')
  const [editStatus, setEditStatus] = useState('')
  const [viewingRecordId, setViewingRecordId] = useState('')
  const [attendanceViewingEmployeeId, setAttendanceViewingEmployeeId] = useState('')
  const [assignmentStatus, setAssignmentStatus] = useState('')

  useEffect(() => {
    if (availableBatches.length === 0) {
      if (batchNumber) setBatchNumber('')
      return
    }
    if (!availableBatches.includes(batchNumber)) {
      setBatchNumber(availableBatches[0])
    }
  }, [availableBatches, batchNumber])

  const clockedInSupervisors = employees
    .filter(
      (employee) =>
        employee.role === 'decortication-supervisor' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)
  const clockedInOperators = employees
    .filter(
      (employee) =>
        employee.role === 'decorticator-operator' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)

  const filteredRecords =
    selectedBatchFilter === 'all'
      ? decorticationRecords.filter(
          (record) => record.date >= dateFrom && record.date <= dateTo,
        )
      : decorticationRecords.filter(
          (record) => normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
        )
  const dryingByDecorticationRecordId = dryingRecords.reduce((map, record) => {
    if (map[record.decorticationRecordId] == null) {
      map[record.decorticationRecordId] = record.totalDriedKg
    }
    return map
  }, {})
  const recordsWithDrying = filteredRecords.map((record) => {
    const driedFibreKg = Number((dryingByDecorticationRecordId[record.id] ?? 0).toFixed(1))
    return {
      ...record,
      driedFibreKg,
      machineEfficiency: getDecorticationMachineEfficiency(record, driedFibreKg),
    }
  })
  const sortedDecorticationRecords = [...recordsWithDrying].sort((a, b) =>
    a.date === b.date ? b.shiftNumber - a.shiftNumber : b.date.localeCompare(a.date),
  )
  const filteredAssignments =
    selectedBatchFilter === 'all'
      ? decorticationAssignments.filter(
          (assignment) => assignment.date >= dateFrom && assignment.date <= dateTo,
        )
      : decorticationAssignments.filter(
          (assignment) =>
            normalizeBatchNumber(assignment.batchNumber) === selectedBatchFilter,
        )
  const supervisorAttendance = Object.values(
    filteredAssignments.reduce((map, assignment) => {
      if (!map[assignment.supervisorId]) {
        map[assignment.supervisorId] = {
          id: assignment.supervisorId,
          name: assignment.supervisorName,
          days: new Set(),
        }
      }
      map[assignment.supervisorId].days.add(assignment.date)
      return map
    }, {}),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      daysWorked: item.days.size,
    }))
    .sort((a, b) => b.daysWorked - a.daysWorked)
  const operatorAttendance = Object.values(
    filteredAssignments.reduce((map, assignment) => {
      assignment.operatorIds.forEach((operatorId, index) => {
        if (!map[operatorId]) {
          map[operatorId] = {
            id: operatorId,
            name: assignment.operatorNames[index] ?? operatorId,
            days: new Set(),
          }
        }
        map[operatorId].days.add(assignment.date)
      })
      return map
    }, {}),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      daysWorked: item.days.size,
    }))
    .sort((a, b) => b.daysWorked - a.daysWorked)
  const totalSupervisorAttendanceDays = supervisorAttendance.reduce(
    (sum, item) => sum + item.daysWorked,
    0,
  )
  const totalOperatorAttendanceDays = operatorAttendance.reduce(
    (sum, item) => sum + item.daysWorked,
    0,
  )
  const attendanceRows = [
    ...supervisorAttendance.map((item) => ({
      id: item.id,
      name: item.name,
      role: 'Decortication Supervisor',
      daysWorked: item.daysWorked,
    })),
    ...operatorAttendance.map((item) => ({
      id: item.id,
      name: item.name,
      role: 'Decorticator Operator',
      daysWorked: item.daysWorked,
    })),
  ].sort((a, b) => b.daysWorked - a.daysWorked)
  const totalFibreKg = recordsWithDrying.reduce((sum, record) => sum + record.driedFibreKg, 0)
  const totalLeafInputKg = recordsWithDrying.reduce((sum, record) => sum + (record.leafInputKg ?? 0), 0)
  const totalWaterM3 = filteredRecords.reduce((sum, record) => sum + record.waterM3, 0)
  const totalRuntimeHours = filteredRecords.reduce((sum, record) => sum + record.runtimeHours, 0)
  const machineShiftCount = filteredRecords.length
  const efficiencyValues = recordsWithDrying
    .map((record) => record.machineEfficiency)
    .filter((value) => value !== null)
  const averageMachineEfficiency =
    efficiencyValues.length > 0
      ? Number(
          (
            efficiencyValues.reduce((sum, value) => sum + value, 0) / efficiencyValues.length
          ).toFixed(2),
        )
      : 0
  const averageFibrePerMachinePerShift =
    machineShiftCount > 0 ? Number((totalFibreKg / machineShiftCount).toFixed(1)) : 0
  const machineSummary = machines.map((machineCode) => {
    const records = recordsWithDrying.filter((record) => record.machine === machineCode)
    const machineEfficiencyValues = records
      .map((record) => record.machineEfficiency)
      .filter((value) => value !== null)
    return {
      machine: machineCode,
      shifts: records.length,
      leafInputKg: Number(records.reduce((sum, record) => sum + (record.leafInputKg ?? 0), 0).toFixed(1)),
      fibreKg: Number(records.reduce((sum, record) => sum + record.driedFibreKg, 0).toFixed(1)),
      waterM3: Number(records.reduce((sum, record) => sum + record.waterM3, 0).toFixed(1)),
      runtimeHours: Number(records.reduce((sum, record) => sum + record.runtimeHours, 0).toFixed(1)),
      efficiency:
        machineEfficiencyValues.length > 0
          ? Number(
              (
                machineEfficiencyValues.reduce((sum, value) => sum + value, 0) /
                machineEfficiencyValues.length
              ).toFixed(2),
            )
          : null,
    }
  })
  const staffingWarnings = getDecorticationStaffingWarnings(
    supervisorId,
    selectedOperatorIds.length,
  )

  function handleOperatorToggle(operatorId) {
    setSelectedOperatorIds((prev) =>
      prev.includes(operatorId)
        ? prev.filter((id) => id !== operatorId)
        : [...prev, operatorId],
    )
  }

  function handleCreateAssignment(event) {
    event.preventDefault()
    const shift = Number(shiftNumber)
    if (!canManageDecortication) {
      setAssignmentStatus('You do not have permission to assign decortication teams.')
      return
    }
    if (!shiftDate || !batchNumber) {
      setAssignmentStatus('Date and batch number are required.')
      return
    }
    if (Number.isNaN(shift) || shift <= 0) {
      setAssignmentStatus('Shift number must be greater than zero.')
      return
    }
    const supervisor = supervisorId
      ? employees.find((employee) => employee.id === supervisorId)
      : null
    if (supervisorId && !supervisor) {
      setAssignmentStatus('Selected supervisor could not be found.')
      return
    }
    const warnings = getDecorticationStaffingWarnings(supervisorId, selectedOperatorIds.length)
    const result = onCreateDecorticationShift({
      assignmentId: `ASG-${Date.now()}`,
      date: shiftDate,
      machine,
      shiftNumber: shift,
      batchNumber,
      supervisorId: supervisor?.id ?? '',
      supervisorName: supervisor?.name ?? '',
      operatorIds: selectedOperatorIds,
      operatorNames: selectedOperatorIds
        .map((id) => employees.find((employee) => employee.id === id)?.name)
        .filter(Boolean),
      fibreKg: 0,
      waterM3: 0,
      runtimeHours: 0,
      leafInputKg: 0,
    })
    if (!result.ok) {
      setAssignmentStatus(result.message)
      return
    }
    setSelectedOperatorIds([])
    setAssignmentStatus(
      warnings.length > 0
        ? `Warning: ${warnings.join(' ')} Team assignment saved. It is now visible in Decortication Records.`
        : 'Team assignment saved. It is now visible in Decortication Records.',
    )
    setShowProductionRecords(true)
    openSection('records')
  }

  function handleDeleteRecord(record) {
    if (!canManageDecortication) {
      return
    }
    const confirmed = window.confirm(
      `Delete ${record.machine} shift ${record.shiftNumber} on ${formatDisplayDate(record.date)}? This cannot be undone.`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeleteDecorticationRecord(record.id)
    if (!result.ok) {
      setEditStatus(result.message)
      return
    }
    if (editingRecordId === record.id) {
      cancelEditingRecord()
    }
    if (viewingRecordId === record.id) {
      setViewingRecordId('')
    }
    setEditStatus(result.message)
  }

  function startEditingRecord(record) {
    setEditingRecordId(record.id)
    setViewingRecordId(record.id)
    setEditDate(record.date)
    setEditMachine(record.machine)
    setEditShiftNumber(String(record.shiftNumber))
    setEditBatchNumber(normalizeBatchNumber(record.batchNumber))
    setEditSupervisorId(record.supervisorId ?? '')
    setEditOperatorIds([...(record.operatorIds ?? [])])
    setEditWaterM3(record.waterM3 > 0 ? String(record.waterM3) : '')
    setEditRuntimeHours(record.runtimeHours > 0 ? String(record.runtimeHours) : '')
    setEditLeafInputKg(record.leafInputKg > 0 ? String(record.leafInputKg) : '')
    setEditStatus('')
  }

  function cancelEditingRecord() {
    setEditingRecordId('')
    setEditStatus('')
  }

  function handleEditOperatorToggle(operatorId) {
    setEditOperatorIds((prev) =>
      prev.includes(operatorId)
        ? prev.filter((id) => id !== operatorId)
        : [...prev, operatorId],
    )
  }

  function handleSaveRecordEdit(event) {
    event.preventDefault()
    if (!canManageDecortication || !editingRecordId) {
      return
    }
    const shift = Number(editShiftNumber)
    if (!editDate || !editBatchNumber) {
      setEditStatus('Date and batch number are required.')
      return
    }
    if (Number.isNaN(shift) || shift <= 0) {
      setEditStatus('Shift number must be greater than zero.')
      return
    }
    const water = editWaterM3 === '' ? 0 : Number(editWaterM3)
    const runtime = editRuntimeHours === '' ? 0 : Number(editRuntimeHours)
    const leafInput = editLeafInputKg === '' ? 0 : Number(editLeafInputKg)
    if ([water, runtime, leafInput].some((value) => Number.isNaN(value) || value < 0)) {
      setEditStatus('Leaves, water, and runtime must be zero or positive numbers.')
      return
    }
    const supervisor = editSupervisorId
      ? employees.find((employee) => employee.id === editSupervisorId)
      : null
    if (editSupervisorId && !supervisor) {
      setEditStatus('Selected supervisor could not be found.')
      return
    }
    const operatorNames = editOperatorIds
      .map((id) => employees.find((employee) => employee.id === id)?.name)
      .filter(Boolean)
    const result = onUpdateDecorticationRecord(editingRecordId, {
      date: editDate,
      machine: editMachine,
      shiftNumber: shift,
      batchNumber: editBatchNumber,
      supervisorId: supervisor?.id ?? '',
      supervisorName: supervisor?.name ?? '',
      operatorIds: editOperatorIds,
      operatorNames,
      leafInputKg: leafInput,
      waterM3: water,
      runtimeHours: runtime,
    })
    if (!result.ok) {
      setEditStatus(result.message)
      return
    }
    const warnings = getDecorticationStaffingWarnings(editSupervisorId, editOperatorIds.length)
    setEditStatus(
      warnings.length > 0
        ? `Warning: ${warnings.join(' ')} ${result.message}`
        : result.message,
    )
    setEditingRecordId('')
  }

  const allDecorticationSupervisors = employees
    .filter((employee) => employee.role === 'decortication-supervisor')
    .sort(compareEmployeesByName)
  const allDecorticatorOperators = employees
    .filter((employee) => employee.role === 'decorticator-operator')
    .sort(compareEmployeesByName)
  const editStaffingWarnings = editingRecordId
    ? getDecorticationStaffingWarnings(editSupervisorId, editOperatorIds.length)
    : []
  const pendingShiftDuplicate = findDuplicateDecorticationShift(decorticationRecords, {
    date: shiftDate,
    machine,
    shiftNumber,
  })
  const editShiftDuplicate =
    editingRecordId &&
    findDuplicateDecorticationShift(
      decorticationRecords,
      {
        date: editDate,
        machine: editMachine,
        shiftNumber: editShiftNumber,
      },
      editingRecordId,
    )

  return (
    <section className="panel">
      <h2>Decortication</h2>
      <p>
        Track machine staffing, leaf input, water consumption, runtime, and batch assignment for D2,
        D3, and D4. Dried fibre is synced from the Drying page. Machine efficiency is calculated as
        dried fibre divided by leaves used.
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
          <h3>Total Shifts</h3>
          <p>{filteredRecords.length}</p>
        </article>
        <article className="card">
          <h3>Total Leaves Used</h3>
          <p>{totalLeafInputKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Total Fibre</h3>
          <p>{totalFibreKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average Machine Efficiency</h3>
          <p>{formatDecorticationEfficiencyPercent(averageMachineEfficiency > 0 ? averageMachineEfficiency : null)}</p>
        </article>
        <article className="card">
          <h3>Total Water</h3>
          <p>{totalWaterM3.toLocaleString()} m3</p>
        </article>
        <article className="card">
          <h3>Total Runtime</h3>
          <p>{totalRuntimeHours.toLocaleString()} hrs</p>
        </article>
        <article className="card">
          <h3>Average Fibre per Machine per Shift</h3>
          <p>{averageFibrePerMachinePerShift.toLocaleString()} kg</p>
        </article>
      </div>

      <CollapsibleSection
        sectionId="assign-team"
        title="Assign Team"
        isOpen={showAssignment}
        onToggle={() => setShowAssignment((prev) => !prev)}
        canExpand={canManageDecortication}
        deniedMessage="Only Admin or Production Manager can open this section."
      >
        <form className="form-grid" onSubmit={handleCreateAssignment}>
          <label>
            Machine
            <select value={machine} onChange={(event) => setMachine(event.target.value)}>
              {machines.map((machineCode) => (
                <option key={machineCode} value={machineCode}>
                  {machineCode}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              value={shiftDate}
              onChange={(event) => setShiftDate(event.target.value)}
            />
          </label>
          <label>
            Shift Number
            <input
              type="number"
              min="1"
              value={shiftNumber}
              onChange={(event) => setShiftNumber(event.target.value)}
            />
          </label>
          <label>
            Batch Number
            <select value={batchNumber} onChange={(event) => setBatchNumber(event.target.value)}>
              {availableBatches.map((batch) => (
                <option key={batch} value={batch}>
                  {batch}
                </option>
              ))}
            </select>
          </label>
          <label>
            Supervisor (clocked in)
            <select value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)}>
              <option value="">Select supervisor</option>
              {clockedInSupervisors.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Operators (clocked in, standard 7)
            <div className="checklist">
              {clockedInOperators.map((operator) => (
                <label key={operator.id} className="check-item">
                  <span>{operator.name}</span>
                  <input
                    type="checkbox"
                    checked={selectedOperatorIds.includes(operator.id)}
                    onChange={() => handleOperatorToggle(operator.id)}
                  />
                </label>
              ))}
            </div>
          </label>
          {pendingShiftDuplicate ? (
            <div className="staffing-warning" role="alert">
              {formatDecorticationShiftConflictMessage({
                date: shiftDate,
                machine,
                shiftNumber,
              })}
            </div>
          ) : null}
          {staffingWarnings.length > 0 ? (
            <div className="staffing-warning" role="alert">
              <strong>Staffing advisory</strong>
              <ul>
                {staffingWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
              <p>You can still save this shift assignment.</p>
            </div>
          ) : null}
          <button type="submit" disabled={!canManageDecortication || Boolean(pendingShiftDuplicate)}>
            Save Team Assignment
          </button>
        </form>
        <div className="placeholder">
          Standard staffing per machine shift is 1 supervisor + 7 operators. The app will warn if
          this is not met, but you can still save the shift.
        </div>
        {assignmentStatus ? (
          <div
            className={
              assignmentStatus.startsWith('Warning:') ? 'staffing-warning' : 'placeholder'
            }
          >
            {assignmentStatus}
          </div>
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="machine-summary"
        title="Machine Summary"
        isOpen={showMachineSummary}
        onToggle={() => setShowMachineSummary((prev) => !prev)}
        canExpand={canViewDecortication}
        deniedMessage="Only Admin, Production Manager, or Decortication Supervisor can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Machine</th>
                <th>Shifts</th>
                <th>Leaves (kg)</th>
                <th>Dried Fibre (kg)</th>
                <th>Water (m3)</th>
                <th>Runtime (hrs)</th>
                <th>Efficiency</th>
              </tr>
            </thead>
            <tbody>
              {machineSummary.map((item) => (
                <tr key={item.machine}>
                  <td>{item.machine}</td>
                  <td>{item.shifts}</td>
                  <td>{item.leafInputKg}</td>
                  <td>{item.fibreKg}</td>
                  <td>{item.waterM3}</td>
                  <td>{item.runtimeHours}</td>
                  <td>{formatDecorticationEfficiencyPercent(item.efficiency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="records"
        title="Decortication Records"
        isOpen={showProductionRecords}
        onToggle={() => setShowProductionRecords((prev) => !prev)}
        canExpand={canViewDecortication}
        deniedMessage="Only Admin, Production Manager, or Decortication Supervisor can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Machine</th>
                <th>Shift</th>
                <th>Batch</th>
                <th>Stock Code</th>
                <th>Supervisor</th>
                <th>Operators</th>
                <th>Leaves (kg)</th>
                <th>Dried Fibre (kg)</th>
                <th>Water (m3)</th>
                <th>Runtime (hrs)</th>
                <th>Efficiency</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedDecorticationRecords.map((record) => (
                <Fragment key={record.id}>
                  <tr key={record.id}>
                    <td>{formatDisplayDate(record.date)}</td>
                    <td>{record.machine}</td>
                    <td>{record.shiftNumber}</td>
                    <td>{normalizeBatchNumber(record.batchNumber)}</td>
                    <td>{buildStockCode(record.batchNumber, 'UBR')}</td>
                    <td>{record.supervisorName}</td>
                    <td>{record.operatorIds.length}</td>
                    <td>{record.leafInputKg > 0 ? record.leafInputKg : 'Pending'}</td>
                    <td>
                      {record.driedFibreKg > 0 ? record.driedFibreKg : 'Pending'}
                    </td>
                    <td>
                      {record.waterM3 > 0 ? record.waterM3 : 'Pending'}
                    </td>
                    <td>
                      {record.runtimeHours > 0 ? record.runtimeHours : 'Pending'}
                    </td>
                    <td>{formatDecorticationEfficiencyPercent(record.machineEfficiency)}</td>
                    <td>
                      {editingRecordId === record.id ? (
                        <span>Editing below</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditingRecord(record)}
                            disabled={!canManageDecortication}
                          >
                            Edit Shift
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => handleDeleteRecord(record)}
                            disabled={!canManageDecortication}
                          >
                            Delete Shift
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setViewingRecordId((prev) => (prev === record.id ? '' : record.id))
                            }
                          >
                            {viewingRecordId === record.id ? 'Hide Record' : 'View Record'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                  {editingRecordId === record.id && (
                    <tr key={`${record.id}-edit`}>
                      <td colSpan="13">
                        <form className="form-grid record-edit-form" onSubmit={handleSaveRecordEdit}>
                          <h4>Edit shift details</h4>
                          <label>
                            Machine
                            <select
                              value={editMachine}
                              onChange={(event) => setEditMachine(event.target.value)}
                            >
                              {machines.map((machineCode) => (
                                <option key={machineCode} value={machineCode}>
                                  {machineCode}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Date
                            <input
                              type="date"
                              value={editDate}
                              onChange={(event) => setEditDate(event.target.value)}
                            />
                          </label>
                          <label>
                            Shift Number
                            <input
                              type="number"
                              min="1"
                              value={editShiftNumber}
                              onChange={(event) => setEditShiftNumber(event.target.value)}
                            />
                          </label>
                          <label>
                            Batch Number
                            <select
                              value={editBatchNumber}
                              onChange={(event) => setEditBatchNumber(event.target.value)}
                            >
                              {availableBatches.map((batch) => (
                                <option key={batch} value={batch}>
                                  {batch}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Supervisor
                            <select
                              value={editSupervisorId}
                              onChange={(event) => setEditSupervisorId(event.target.value)}
                            >
                              <option value="">No supervisor</option>
                              {allDecorticationSupervisors.map((person) => (
                                <option key={person.id} value={person.id}>
                                  {person.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Operators (standard 7)
                            <div className="checklist">
                              {allDecorticatorOperators.map((operator) => (
                                <label key={operator.id} className="check-item">
                                  <span>{operator.name}</span>
                                  <input
                                    type="checkbox"
                                    checked={editOperatorIds.includes(operator.id)}
                                    onChange={() => handleEditOperatorToggle(operator.id)}
                                  />
                                </label>
                              ))}
                            </div>
                          </label>
                          <label>
                            Leaves used (kg)
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={editLeafInputKg}
                              onChange={(event) => setEditLeafInputKg(event.target.value)}
                              placeholder="0"
                            />
                          </label>
                          <div className="placeholder">
                            Dried fibre (kg):{' '}
                            {record.driedFibreKg > 0 ? record.driedFibreKg : 'Pending — record on Drying page'}
                          </div>
                          <label>
                            Water (m3)
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={editWaterM3}
                              onChange={(event) => setEditWaterM3(event.target.value)}
                              placeholder="0"
                            />
                          </label>
                          <label>
                            Runtime (hrs)
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={editRuntimeHours}
                              onChange={(event) => setEditRuntimeHours(event.target.value)}
                              placeholder="0"
                            />
                          </label>
                          {editLeafInputKg && record.driedFibreKg > 0 ? (
                            <div className="placeholder">
                              Machine efficiency:{' '}
                              {formatDecorticationEfficiencyPercent(
                                getDecorticationMachineEfficiency(
                                  { leafInputKg: Number(editLeafInputKg) },
                                  record.driedFibreKg,
                                ),
                              )}
                            </div>
                          ) : null}
                          {editStaffingWarnings.length > 0 ? (
                            <div className="staffing-warning" role="alert">
                              <strong>Staffing advisory</strong>
                              <ul>
                                {editStaffingWarnings.map((warning) => (
                                  <li key={warning}>{warning}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {editShiftDuplicate ? (
                            <div className="staffing-warning" role="alert">
                              {formatDecorticationShiftConflictMessage({
                                date: editDate,
                                machine: editMachine,
                                shiftNumber: editShiftNumber,
                              })}
                            </div>
                          ) : null}
                          <div className="record-edit-actions">
                            <button type="submit" disabled={Boolean(editShiftDuplicate)}>
                              Save Changes
                            </button>
                            <button type="button" className="secondary-button" onClick={cancelEditingRecord}>
                              Cancel
                            </button>
                          </div>
                        </form>
                        {editStatus ? <div className="placeholder">{editStatus}</div> : null}
                      </td>
                    </tr>
                  )}
                  {viewingRecordId === record.id && editingRecordId !== record.id && (
                    <tr key={`${record.id}-detail`}>
                      <td colSpan="13">
                        <div className="placeholder">
                          <strong>
                            {record.machine} | Shift {record.shiftNumber} |{' '}
                            {formatDisplayDate(record.date)}
                          </strong>
                          <div>Supervisor: {record.supervisorName}</div>
                          <div>Operators: {record.operatorNames.join(', ')}</div>
                          <div>
                            Leaves: {record.leafInputKg > 0 ? `${record.leafInputKg} kg` : 'Pending'}
                          </div>
                          <div>
                            Dried fibre:{' '}
                            {record.driedFibreKg > 0 ? `${record.driedFibreKg} kg` : 'Pending (from Drying)'}
                          </div>
                          <div>
                            Efficiency:{' '}
                            {formatDecorticationEfficiencyPercent(record.machineEfficiency)}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="attendance"
        title="Employee Attendance Summary"
        isOpen={showAttendanceSummary}
        onToggle={() => setShowAttendanceSummary((prev) => !prev)}
        canExpand={canViewDecortication}
        deniedMessage="Only Admin, Production Manager, or Decortication Supervisor can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Days Worked</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {attendanceRows.map((row) => (
                <Fragment key={row.id}>
                  <tr>
                    <td>{row.name}</td>
                    <td>{row.role}</td>
                    <td>{row.daysWorked}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceViewingEmployeeId((prev) =>
                            prev === row.id ? '' : row.id,
                          )
                        }
                      >
                        {attendanceViewingEmployeeId === row.id ? 'Hide Record' : 'View Record'}
                      </button>
                    </td>
                  </tr>
                  {attendanceViewingEmployeeId === row.id && (
                    <tr>
                      <td colSpan="4">
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>Date</th>
                                <th>Machine</th>
                                <th>Shift</th>
                                <th>Batch</th>
                                <th>Role In Shift</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...filteredAssignments]
                                .filter(
                                  (assignment) =>
                                    assignment.supervisorId === row.id ||
                                    assignment.operatorIds.includes(row.id),
                                )
                                .sort((a, b) =>
                                  a.date === b.date
                                    ? b.shiftNumber - a.shiftNumber
                                    : b.date.localeCompare(a.date),
                                )
                                .map((assignment) => (
                                  <tr key={`${row.id}-${assignment.id}`}>
                                    <td>{formatDisplayDate(assignment.date)}</td>
                                    <td>{assignment.machine}</td>
                                    <td>{assignment.shiftNumber}</td>
                                    <td>{normalizeBatchNumber(assignment.batchNumber)}</td>
                                    <td>
                                      {assignment.supervisorId === row.id
                                        ? 'Supervisor'
                                        : 'Operator'}
                                    </td>
                                  </tr>
                                ))}
                              {!filteredAssignments.some(
                                (assignment) =>
                                  assignment.supervisorId === row.id ||
                                  assignment.operatorIds.includes(row.id),
                              ) && (
                                <tr>
                                  <td colSpan="5">
                                    No shift attendance records found for this employee in the
                                    current filter.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}

function DryingPage({
  currentUser,
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  decorticationRecords,
  dryingAssignments,
  dryingRecords,
  onAddDryingRecord,
  onUpdateDryingRecord,
  onCancelDryingRecord,
  onSaveDryingTeamAssignment,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const { openSection } = usePageSection()
  const [showDryingEntry, setShowDryingEntry] = useState(false)
  const [showDryingRecords, setShowDryingRecords] = useState(false)
  const [showAttendanceSummary, setShowAttendanceSummary] = useState(false)
  const [selectedDecorticationRecordId, setSelectedDecorticationRecordId] = useState('')
  const [weighedDate, setWeighedDate] = useState(dateTo)
  const [currentBundleWeight, setCurrentBundleWeight] = useState('')
  const [pendingBundleWeights, setPendingBundleWeights] = useState([])
  const [entryStatus, setEntryStatus] = useState('')
  const [editingRecordId, setEditingRecordId] = useState('')
  const [attendanceViewingEmployeeId, setAttendanceViewingEmployeeId] = useState('')
  const [teamAssignmentDate, setTeamAssignmentDate] = useState(dateTo)
  const [selectedTeamDryerIds, setSelectedTeamDryerIds] = useState([])
  const [teamAssignmentStatus, setTeamAssignmentStatus] = useState('')

  const canManageDrying = currentUserDataEntryPermissions.has('drying-entry')
  const canViewDrying =
    canManageDrying || currentUser?.role === 'decortication-supervisor'
  const canSubmitDryingEntry = canManageDrying
  const canAssignDryingTeam = canManageDrying

  const filteredDryingAssignments = dryingAssignments.filter(
    (assignment) => assignment.date >= dateFrom && assignment.date <= dateTo,
  )
  const teamAssignmentOptions = [...filteredDryingAssignments]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((assignment) => assignment.date)
    .filter((date, index, dates) => dates.indexOf(date) === index)

  useEffect(() => {
    const existing = dryingAssignments.find((assignment) => assignment.date === teamAssignmentDate)
    setSelectedTeamDryerIds(existing?.dryerIds ?? [])
  }, [teamAssignmentDate, dryingAssignments])

  const filteredDryingRecords =
    selectedBatchFilter === 'all'
      ? dryingRecords.filter((record) => record.weighedDate >= dateFrom && record.weighedDate <= dateTo)
      : dryingRecords.filter(
          (record) => normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
        )
  const sortedDryingRecords = [...filteredDryingRecords].sort((a, b) =>
    a.weighedDate === b.weighedDate
      ? b.shiftNumber - a.shiftNumber
      : b.weighedDate.localeCompare(a.weighedDate),
  )
  const distinctDryingDates = new Set(filteredDryingRecords.map((record) => record.weighedDate)).size
  const totalDriedKg = filteredDryingRecords.reduce((sum, record) => sum + record.totalDriedKg, 0)
  const totalDryingTimeDays = filteredDryingRecords.reduce((sum, record) => sum + record.dryingTimeDays, 0)
  const averageKgPerDay =
    distinctDryingDates > 0 ? Number((totalDriedKg / distinctDryingDates).toFixed(1)) : 0
  const averageDryingTimeDays =
    filteredDryingRecords.length > 0
      ? Number((totalDryingTimeDays / filteredDryingRecords.length).toFixed(2))
      : 0

  const dryingRecordByDecorticationId = dryingRecords.reduce((map, record) => {
    map[record.decorticationRecordId] = record
    return map
  }, {})
  const availableShiftOptions = decorticationRecords
    .filter(
      (record) =>
        !dryingRecordByDecorticationId[record.id] ||
        dryingRecordByDecorticationId[record.id]?.id === editingRecordId,
    )
    .sort((a, b) => (a.date === b.date ? b.shiftNumber - a.shiftNumber : b.date.localeCompare(a.date)))
  const editingRecord = dryingRecords.find((record) => record.id === editingRecordId) ?? null

  const employeeAttendance = Object.values(
    (() => {
      const map = {}
      filteredDryingAssignments.forEach((assignment) => {
        assignment.dryerIds.forEach((dryerId, index) => {
          if (!map[dryerId]) {
            map[dryerId] = {
              id: dryerId,
              name:
                assignment.dryerNames?.[index] ??
                employees.find((employee) => employee.id === dryerId)?.name ??
                'Unknown',
              role: 'Dryer',
              assignedDays: new Set(),
              shifts: 0,
            }
          }
          map[dryerId].assignedDays.add(assignment.date)
        })
      })
      filteredDryingRecords.forEach((record) => {
        if (!map[record.dryerId]) {
          map[record.dryerId] = {
            id: record.dryerId,
            name: record.dryerName,
            role: 'Dryer',
            assignedDays: new Set(),
            shifts: 0,
          }
        }
        map[record.dryerId].shifts += 1
      })
      return map
    })(),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      daysWorked: item.assignedDays.size,
      shiftsHandled: item.shifts,
    }))
    .sort((a, b) => b.daysWorked - a.daysWorked || b.shiftsHandled - a.shiftsHandled)

  const activeDryers = employees
    .filter((employee) => employee.role === 'dryer' && clockedInIds.includes(employee.id))
    .sort(compareEmployeesByName)
  const selectedAttendanceEmployee = employeeAttendance.find(
    (item) => item.id === attendanceViewingEmployeeId,
  )

  function handleTeamDryerToggle(dryerId) {
    setSelectedTeamDryerIds((prev) =>
      prev.includes(dryerId) ? prev.filter((id) => id !== dryerId) : [...prev, dryerId],
    )
  }

  function handleSaveTeamAssignment(event) {
    event.preventDefault()
    if (!canAssignDryingTeam) {
      setTeamAssignmentStatus('You do not have permission to assign the drying team.')
      return
    }
    if (!teamAssignmentDate) {
      setTeamAssignmentStatus('Select a team date.')
      return
    }
    if (selectedTeamDryerIds.length === 0) {
      setTeamAssignmentStatus('Select at least one clocked-in dryer for the team.')
      return
    }
    const dryerNames = selectedTeamDryerIds
      .map((id) => employees.find((employee) => employee.id === id)?.name)
      .filter(Boolean)
    onSaveDryingTeamAssignment({
      date: teamAssignmentDate,
      dryerIds: selectedTeamDryerIds,
      dryerNames,
      assignedById: currentUser?.id ?? '',
      assignedByName: currentUser?.name ?? '',
    })
    setTeamAssignmentStatus('Drying team assignment saved. Attendance summary updated.')
  }

  function resetEntryForm(message = '') {
    setEditingRecordId('')
    setSelectedDecorticationRecordId('')
    setWeighedDate(dateTo)
    setCurrentBundleWeight('')
    setPendingBundleWeights([])
    setEntryStatus(message)
  }

  function startEditingRecord(record) {
    if (!canManageDrying) {
      return
    }
    setEditingRecordId(record.id)
    setSelectedDecorticationRecordId(record.decorticationRecordId)
    setWeighedDate(record.weighedDate)
    setPendingBundleWeights([...record.bundleWeights])
    setCurrentBundleWeight('')
    setEntryStatus(
      `Editing drying record for ${formatDisplayDate(record.weighedDate)} (${record.machine}, shift ${record.shiftNumber}).`,
    )
    setShowDryingEntry(true)
    openSection('record-output')
  }

  function handleBundleWeightKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      handleAddBundleWeight()
    }
  }

  function handleAddBundleWeight() {
    const weight = Number(currentBundleWeight)
    if (Number.isNaN(weight) || weight <= 0) {
      setEntryStatus('Enter a valid positive bundle weight before adding another bundle.')
      return
    }
    setPendingBundleWeights((prev) => [...prev, Number(weight.toFixed(1))])
    setCurrentBundleWeight('')
    setEntryStatus('')
  }

  function handleUndoLastBundle() {
    setPendingBundleWeights((prev) => prev.slice(0, -1))
    setEntryStatus('')
  }

  function handleCancelInProgressEntry() {
    resetEntryForm('Entry cleared. You can start again.')
  }

  function handleCancelSavedRecord(record) {
    if (!canManageDrying) {
      return
    }
    const confirmed = window.confirm(
      `Cancel the drying record for ${formatDisplayDate(record.weighedDate)} (${record.machine}, shift ${record.shiftNumber})? The decorticator shift will be available to weigh again.`,
    )
    if (!confirmed) {
      return
    }
    const result = onCancelDryingRecord(record.id)
    setEntryStatus(result.message)
    if (result.ok) {
      if (editingRecordId === record.id) {
        resetEntryForm()
      }
      setShowDryingEntry(true)
      openSection('record-output')
    }
  }

  function handleSubmitDryingEntry(event) {
    event.preventDefault()
    if (!canSubmitDryingEntry) {
      setEntryStatus('Only Admin, Production Manager, or a clocked-in Dryer can record drying output.')
      return
    }
    if (!selectedDecorticationRecordId || !weighedDate) {
      setEntryStatus('Select a decortication shift and weighing date.')
      return
    }
    const sourceRecord = decorticationRecords.find((record) => record.id === selectedDecorticationRecordId)
    if (!sourceRecord) {
      setEntryStatus('Selected decortication shift could not be found.')
      return
    }
    if (
      !editingRecordId &&
      dryingRecordByDecorticationId[selectedDecorticationRecordId]
    ) {
      setEntryStatus('This decorticator shift already has drying output recorded.')
      return
    }
    const typedWeight = Number(currentBundleWeight)
    const bundleWeights =
      !Number.isNaN(typedWeight) && typedWeight > 0
        ? [...pendingBundleWeights, Number(typedWeight.toFixed(1))]
        : [...pendingBundleWeights]
    if (bundleWeights.length === 0) {
      setEntryStatus('Add at least one valid positive bundle weight before completing.')
      return
    }
    const total = Number(bundleWeights.reduce((sum, weight) => sum + weight, 0).toFixed(1))
    const dryingTimeDays = Math.max(
      0,
      Math.floor((new Date(weighedDate).getTime() - new Date(sourceRecord.date).getTime()) / (1000 * 60 * 60 * 24)),
    )
    if (editingRecordId) {
      const result = onUpdateDryingRecord(editingRecordId, {
        weighedDate,
        bundleWeights,
        totalDriedKg: total,
        dryingTimeDays,
        decorticationDate: sourceRecord.date,
      })
      setEntryStatus(result.message)
      if (result.ok) {
        resetEntryForm()
        setShowDryingRecords(true)
        openSection('records')
      }
      return
    }
    const result = onAddDryingRecord({
      decorticationRecordId: sourceRecord.id,
      decorticationDate: sourceRecord.date,
      weighedDate,
      machine: sourceRecord.machine,
      shiftNumber: sourceRecord.shiftNumber,
      batchNumber: sourceRecord.batchNumber,
      bundleWeights,
      totalDriedKg: total,
      dryingTimeDays,
      dryerId: currentUser?.id ?? 'SYSTEM',
      dryerName: currentUser?.name ?? 'System',
    })
    if (!result.ok) {
      setEntryStatus(result.message)
      return
    }
    resetEntryForm(result.message)
    setShowDryingRecords(true)
    openSection('records')
  }

  return (
    <section className="panel">
      <h2>Drying</h2>
      <p>
        Record weighed fibre bundles per decorticator shift. Total dried fibre and drying time are
        synced back to Decortication.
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
          <h3>Shifts Weighed</h3>
          <p>{filteredDryingRecords.length}</p>
        </article>
        <article className="card">
          <h3>Total Dried Fibre</h3>
          <p>{totalDriedKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average Dried kg per Day</h3>
          <p>{averageKgPerDay.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average Drying Time</h3>
          <p>{averageDryingTimeDays} days</p>
        </article>
      </div>

      <CollapsibleSection
        sectionId="record-output"
        title={editingRecordId ? 'Edit Drying Record' : 'Record Drying Output'}
        isOpen={showDryingEntry}
        onToggle={() => setShowDryingEntry((prev) => !prev)}
        canExpand={canManageDrying}
        deniedMessage="Only Admin, Production Manager, or Dryer can open this section."
      >
        <form className="form-grid" onSubmit={handleSubmitDryingEntry}>
          <label>
            Decorticator Shift
            <select
              value={selectedDecorticationRecordId}
              onChange={(event) => setSelectedDecorticationRecordId(event.target.value)}
              disabled={!canSubmitDryingEntry || Boolean(editingRecordId)}
            >
              <option value="">Select shift</option>
              {availableShiftOptions.map((record) => (
                <option key={record.id} value={record.id}>
                  {formatDisplayDate(record.date)} | {record.machine} | Shift {record.shiftNumber} | Batch{' '}
                  {normalizeBatchNumber(record.batchNumber)} | {buildStockCode(record.batchNumber, 'UBR')}
                </option>
              ))}
            </select>
          </label>
          <label>
            Weighing Date
            <input
              type="date"
              value={weighedDate}
              onChange={(event) => setWeighedDate(event.target.value)}
              disabled={!canSubmitDryingEntry}
            />
          </label>
          <label>
            Bundle Weight (kg)
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={currentBundleWeight}
              onChange={(event) => setCurrentBundleWeight(event.target.value)}
              onKeyDown={handleBundleWeightKeyDown}
              placeholder="10.0"
              disabled={!canSubmitDryingEntry}
            />
          </label>
          <button type="button" onClick={handleAddBundleWeight} disabled={!canSubmitDryingEntry}>
            Add Another Bundle
          </button>
          <button
            type="button"
            onClick={handleUndoLastBundle}
            disabled={!canSubmitDryingEntry || pendingBundleWeights.length === 0}
          >
            Undo Last Bundle
          </button>
          <button type="submit" disabled={!canSubmitDryingEntry}>
            {editingRecordId ? 'Save Changes' : 'Complete'}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={handleCancelInProgressEntry}
            disabled={!canSubmitDryingEntry}
          >
            {editingRecordId ? 'Cancel Edit' : 'Cancel Entry'}
          </button>
        </form>
        <div className="placeholder">
          Press <strong>Enter</strong> in the bundle weight field to add another bundle. Use{' '}
          <strong>Complete</strong> when all bundles are entered.
        </div>
        <div className="placeholder">
          Bundles added: {pendingBundleWeights.length}
          {pendingBundleWeights.length > 0
            ? ` | Total so far: ${pendingBundleWeights.reduce((sum, weight) => sum + weight, 0).toFixed(1)} kg`
            : ''}
          {pendingBundleWeights.length > 0
            ? ` | Weights: ${pendingBundleWeights.map((weight) => `${weight} kg`).join(', ')}`
            : ''}
        </div>
        <div className="placeholder">
          Use <strong>Cancel Entry</strong> to clear a mistake before completing. After saving, use{' '}
          <strong>Edit</strong> to change bundle weights or weighing date, or <strong>Cancel Record</strong>{' '}
          to remove the entry and weigh the shift again.
        </div>
        {editingRecord ? (
          <div className="placeholder">
            Editing record for {formatDisplayDate(editingRecord.weighedDate)} | {editingRecord.machine} |
            Shift {editingRecord.shiftNumber}
          </div>
        ) : null}
        {!canSubmitDryingEntry && (
          <div className="placeholder">
            A Dryer must be clocked in to record drying output. Managers and Admin can always record.
          </div>
        )}
        {entryStatus && <div className="placeholder">{entryStatus}</div>}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="records"
        title="Drying Records"
        isOpen={showDryingRecords}
        onToggle={() => setShowDryingRecords((prev) => !prev)}
        canExpand={canViewDrying}
        deniedMessage="Only Admin, Production Manager, Decortication Supervisor, or Dryer can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Weighed Date</th>
                <th>Decortication Date</th>
                <th>Machine</th>
                <th>Shift</th>
                <th>Batch</th>
                <th>Stock Code</th>
                <th>Bundles</th>
                <th>Dried Fibre (kg)</th>
                <th>Drying Time (days)</th>
                {canManageDrying ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {sortedDryingRecords.map((record) => (
                <tr key={record.id}>
                  <td>{formatDisplayDate(record.weighedDate)}</td>
                  <td>{formatDisplayDate(record.decorticationDate)}</td>
                  <td>{record.machine}</td>
                  <td>{record.shiftNumber}</td>
                  <td>{normalizeBatchNumber(record.batchNumber)}</td>
                  <td>{buildStockCode(record.batchNumber, 'UBR')}</td>
                  <td>{record.bundleWeights.length}</td>
                  <td>{record.totalDriedKg}</td>
                  <td>{record.dryingTimeDays}</td>
                  {canManageDrying ? (
                    <td>
                      <button
                        type="button"
                        className="action-link action-link-button"
                        onClick={() => startEditingRecord(record)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="action-link action-link-button cancel-record-button"
                        onClick={() => handleCancelSavedRecord(record)}
                      >
                        Cancel Record
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {sortedDryingRecords.length === 0 && (
                <tr>
                  <td colSpan={canManageDrying ? 10 : 9}>No drying records found for the current filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="attendance"
        title="Employee Attendance Summary"
        isOpen={showAttendanceSummary}
        onToggle={() => setShowAttendanceSummary((prev) => !prev)}
        canExpand={canViewDrying}
        deniedMessage="Only Admin, Production Manager, Decortication Supervisor, or Dryer can open this section."
      >
        {canAssignDryingTeam ? (
          <form className="form-grid" onSubmit={handleSaveTeamAssignment}>
            <label>
              Load saved team assignment
              <select
                value={teamAssignmentOptions.includes(teamAssignmentDate) ? teamAssignmentDate : ''}
                onChange={(event) => {
                  if (event.target.value) {
                    setTeamAssignmentDate(event.target.value)
                  }
                }}
              >
                <option value="">Select saved assignment...</option>
                {teamAssignmentOptions.map((date) => (
                  <option key={date} value={date}>
                    {formatDisplayDate(date)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Team date
              <input
                type="date"
                value={teamAssignmentDate}
                onChange={(event) => setTeamAssignmentDate(event.target.value)}
              />
            </label>
            <label>
              Dryers on team (clocked in)
              <div className="checklist">
                {activeDryers.map((dryer) => (
                  <label key={dryer.id} className="check-item">
                    <span>{dryer.name}</span>
                    <input
                      type="checkbox"
                      checked={selectedTeamDryerIds.includes(dryer.id)}
                      onChange={() => handleTeamDryerToggle(dryer.id)}
                    />
                  </label>
                ))}
              </div>
            </label>
            <button type="submit" disabled={!canAssignDryingTeam}>
              Save Team Assignment
            </button>
          </form>
        ) : null}
        {canAssignDryingTeam ? (
          <div className="placeholder">
            At the start of each day, assign the drying team from clocked-in dryers. Days worked in
            the summary below come from these team assignments.
          </div>
        ) : null}
        {teamAssignmentStatus ? <div className="placeholder">{teamAssignmentStatus}</div> : null}
        <div className="placeholder">
          Clocked-in Dryers today: {activeDryers.length > 0 ? activeDryers.map((item) => item.name).join(', ') : 'None'}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Days Worked</th>
                <th>Shifts Weighed</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {employeeAttendance.map((row) => (
                <Fragment key={row.id}>
                  <tr>
                    <td>{row.name}</td>
                    <td>{row.role}</td>
                    <td>{row.daysWorked}</td>
                    <td>{row.shiftsHandled}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceViewingEmployeeId((prev) => (prev === row.id ? '' : row.id))
                        }
                      >
                        {attendanceViewingEmployeeId === row.id ? 'Hide Record' : 'View Record'}
                      </button>
                    </td>
                  </tr>
                  {attendanceViewingEmployeeId === row.id && (
                    <tr>
                      <td colSpan="5">
                        {filteredDryingAssignments.some((assignment) =>
                          assignment.dryerIds.includes(row.id),
                        ) ? (
                          <div className="placeholder">
                            Team days:{' '}
                            {filteredDryingAssignments
                              .filter((assignment) => assignment.dryerIds.includes(row.id))
                              .map((assignment) => formatDisplayDate(assignment.date))
                              .join(', ')}
                          </div>
                        ) : null}
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>Weighed Date</th>
                                <th>Decortication Date</th>
                                <th>Machine</th>
                                <th>Shift</th>
                                <th>Batch</th>
                                <th>Stock Code</th>
                                <th>Dried Fibre (kg)</th>
                                <th>Drying Time (days)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sortedDryingRecords
                                .filter((record) => record.dryerId === row.id)
                                .map((record) => (
                                  <tr key={`${row.id}-${record.id}`}>
                                    <td>{formatDisplayDate(record.weighedDate)}</td>
                                    <td>{formatDisplayDate(record.decorticationDate)}</td>
                                    <td>{record.machine}</td>
                                    <td>{record.shiftNumber}</td>
                                    <td>{normalizeBatchNumber(record.batchNumber)}</td>
                                    <td>{buildStockCode(record.batchNumber, 'UBR')}</td>
                                    <td>{record.totalDriedKg}</td>
                                    <td>{record.dryingTimeDays}</td>
                                  </tr>
                                ))}
                              {selectedAttendanceEmployee && selectedAttendanceEmployee.id === row.id && !sortedDryingRecords.some((record) => record.dryerId === row.id) && !filteredDryingAssignments.some((assignment) => assignment.dryerIds.includes(row.id)) && (
                                <tr>
                                  <td colSpan="8">No team assignments or drying records found for this employee in the current filter.</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {employeeAttendance.length === 0 && (
                <tr>
                  <td colSpan="5">No drying team assignments or attendance records for this date range.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}

function BrushingPage({
  currentUser,
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  dryingRecords,
  brushingStockMovements,
  brushingDailyRecords,
  onAddBrushingStockMovement,
  onAddBrushingDailyRecord,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const { openSection } = usePageSection()
  const [showStockMovementEntry, setShowStockMovementEntry] = useState(false)
  const [showDailyOutputEntry, setShowDailyOutputEntry] = useState(false)
  const [showDailySummary, setShowDailySummary] = useState(false)
  const [showAttendanceSummary, setShowAttendanceSummary] = useState(false)
  const [movementDate, setMovementDate] = useState(dateTo)
  const [movementStockCode, setMovementStockCode] = useState('')
  const [movementType, setMovementType] = useState('issue')
  const [movementKg, setMovementKg] = useState('')
  const [outputDate, setOutputDate] = useState(dateTo)
  const [outputStockCode, setOutputStockCode] = useState('')
  const [brsKgInput, setBrsKgInput] = useState('')
  const [towKgInput, setTowKgInput] = useState('')
  const [selectedSupervisorIds, setSelectedSupervisorIds] = useState([])
  const [selectedBrusherIds, setSelectedBrusherIds] = useState([])
  const [entryStatus, setEntryStatus] = useState('')
  const [attendanceViewingEmployeeId, setAttendanceViewingEmployeeId] = useState('')

  const canManageBrushing = currentUserDataEntryPermissions.has('brushing-entry')
  const canViewBrushing = canManageBrushing || currentUser?.role === 'brusher'

  const clockedInBrushingSupervisors = employees
    .filter(
      (employee) =>
        employee.role === 'brushing-supervisor' && clockedInIds.includes(employee.id),
    )
    .sort(compareEmployeesByName)
  const clockedInBrushers = employees
    .filter((employee) => employee.role === 'brusher' && clockedInIds.includes(employee.id))
    .sort(compareEmployeesByName)
  const availableUbrStockCodes = useMemo(
    () =>
      Array.from(
        new Set(
          dryingRecords
            .filter((record) =>
              selectedBatchFilter === 'all'
                ? true
                : normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
            )
            .map((record) => buildStockCode(record.batchNumber, record.machine, 'UBR')),
        ),
      ).sort(),
    [dryingRecords, selectedBatchFilter],
  )

  const filteredMovements =
    selectedBatchFilter === 'all'
      ? brushingStockMovements.filter((item) => item.date >= dateFrom && item.date <= dateTo)
      : brushingStockMovements.filter(
          (item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter,
        )
  const sortedMovements = [...filteredMovements].sort((a, b) => b.date.localeCompare(a.date))

  const filteredDailyRecords =
    selectedBatchFilter === 'all'
      ? brushingDailyRecords.filter((item) => item.date >= dateFrom && item.date <= dateTo)
      : brushingDailyRecords.filter(
          (item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter,
        )
  const sortedDailyRecords = [...filteredDailyRecords].sort((a, b) => b.date.localeCompare(a.date))

  const totalUbrUsedKg = filteredDailyRecords.reduce((sum, item) => sum + item.ubrUsedKg, 0)
  const totalBrsKg = filteredDailyRecords.reduce((sum, item) => sum + item.brsKg, 0)
  const totalTowKg = filteredDailyRecords.reduce((sum, item) => sum + item.towKg, 0)
  const averageEfficiency =
    filteredDailyRecords.length > 0
      ? Number(
          (
            filteredDailyRecords.reduce((sum, item) => sum + item.efficiency, 0) /
            filteredDailyRecords.length
          ).toFixed(3),
        )
      : 0
  const uniqueDays = new Set(filteredDailyRecords.map((item) => item.date)).size
  const avgBrsPerDay = uniqueDays > 0 ? Number((totalBrsKg / uniqueDays).toFixed(1)) : 0

  const attendanceRows = Object.values(
    filteredDailyRecords.reduce((map, record) => {
      record.supervisorIds.forEach((id, index) => {
        if (!map[id]) {
          map[id] = {
            id,
            name: record.supervisorNames[index] ?? id,
            role: 'Brushing Supervisor',
            dates: new Set(),
            shifts: 0,
          }
        }
        map[id].dates.add(record.date)
        map[id].shifts += 1
      })
      record.brusherIds.forEach((id, index) => {
        if (!map[id]) {
          map[id] = {
            id,
            name: record.brusherNames[index] ?? id,
            role: 'Brusher',
            dates: new Set(),
            shifts: 0,
          }
        }
        map[id].dates.add(record.date)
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
      shiftsWorked: item.shifts,
    }))
    .sort((a, b) => b.daysWorked - a.daysWorked)

  function calculateUbrUsedForDayStockCode(date, sourceStockCode) {
    const code = canonicalizeFibreStockCode(sourceStockCode)
    return Number(
      brushingStockMovements
        .filter(
          (item) => item.date === date && canonicalizeFibreStockCode(item.sourceStockCode) === code,
        )
        .reduce((sum, item) => sum + (item.type === 'issue' ? item.quantityKg : -item.quantityKg), 0)
        .toFixed(1),
    )
  }

  function handleSupervisorToggle(employeeId) {
    setSelectedSupervisorIds((prev) =>
      prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId],
    )
  }

  function handleBrusherToggle(employeeId) {
    setSelectedBrusherIds((prev) =>
      prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId],
    )
  }

  function handleAddStockMovement(event) {
    event.preventDefault()
    if (!canManageBrushing) {
      setEntryStatus('Only Admin, Production Manager, or Brushing Supervisor can record stock movement.')
      return
    }
    const quantityKg = Number(movementKg)
    if (!movementDate || !movementStockCode || Number.isNaN(quantityKg) || quantityKg <= 0) {
      setEntryStatus('Enter valid date, UBR stock code, and quantity for stock movement.')
      return
    }
    const movementBatch = movementStockCode.split('-').slice(0, 2).join('-')
    const result = onAddBrushingStockMovement({
      date: movementDate,
      batchNumber: normalizeBatchNumber(movementBatch),
      sourceStockCode: movementStockCode,
      machine: getMachineFromStockCode(movementStockCode),
      type: movementType,
      quantityKg: Number(quantityKg.toFixed(1)),
      recordedById: currentUser?.id ?? 'SYSTEM',
      recordedByName: currentUser?.name ?? 'System',
    })
    if (result && result.ok === false) {
      setEntryStatus(result.message)
      return
    }
    setMovementKg('')
    setEntryStatus(result?.message ?? 'Brushing stock movement saved.')
  }

  function handleAddDailyOutput(event) {
    event.preventDefault()
    if (!canManageBrushing) {
      setEntryStatus('Only Admin, Production Manager, or Brushing Supervisor can record daily output.')
      return
    }
    const brsKg = Number(brsKgInput)
    const towKg = Number(towKgInput)
    if (!outputDate || !outputStockCode || Number.isNaN(brsKg) || Number.isNaN(towKg) || brsKg < 0 || towKg < 0) {
      setEntryStatus('Enter valid date, UBR stock code, and non-negative BRS/TOW quantities.')
      return
    }
    if (selectedSupervisorIds.length === 0 || selectedBrusherIds.length === 0) {
      setEntryStatus('Select at least one brushing supervisor and one brusher.')
      return
    }
    const ubrUsedKg = calculateUbrUsedForDayStockCode(outputDate, outputStockCode)
    if (ubrUsedKg <= 0) {
      setEntryStatus('Record UBR stock issue first before logging output for this day and stock code.')
      return
    }
    const outputBatch = outputStockCode.split('-').slice(0, 2).join('-')
    const efficiency = Number((brsKg / ubrUsedKg).toFixed(3))
    const dustLossKg = Number((ubrUsedKg - (brsKg + towKg)).toFixed(1))
    onAddBrushingDailyRecord({
      date: outputDate,
      batchNumber: normalizeBatchNumber(outputBatch),
      sourceStockCode: outputStockCode,
      machine: getMachineFromStockCode(outputStockCode),
      supervisorIds: selectedSupervisorIds,
      supervisorNames: selectedSupervisorIds
        .map((id) => employees.find((employee) => employee.id === id)?.name)
        .filter(Boolean),
      brusherIds: selectedBrusherIds,
      brusherNames: selectedBrusherIds
        .map((id) => employees.find((employee) => employee.id === id)?.name)
        .filter(Boolean),
      ubrUsedKg,
      brsKg: Number(brsKg.toFixed(1)),
      towKg: Number(towKg.toFixed(1)),
      efficiency,
      dustLossKg,
    })
    setBrsKgInput('')
    setTowKgInput('')
    setSelectedSupervisorIds([])
    setSelectedBrusherIds([])
    setEntryStatus('Brushing daily output saved and stock updated for BRS/TOW.')
    setShowDailySummary(true)
    openSection('daily-summary')
  }

  return (
    <section className="panel">
      <h2>Brushing</h2>
      <p>
        Track UBR stock usage and returns during brushing, then record daily BRS/TOW output and
        efficiency.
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
          <h3>Brushing Days</h3>
          <p>{uniqueDays}</p>
        </article>
        <article className="card">
          <h3>UBR Used</h3>
          <p>{totalUbrUsedKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>BRS Produced</h3>
          <p>{totalBrsKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>TOW Produced</h3>
          <p>{totalTowKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Avg BRS per Day</h3>
          <p>{avgBrsPerDay.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average Brushing Efficiency</h3>
          <p>{averageEfficiency}</p>
        </article>
      </div>

      <CollapsibleSection
        sectionId="stock-movement"
        title="UBR Stock Movement"
        isOpen={showStockMovementEntry}
        onToggle={() => setShowStockMovementEntry((prev) => !prev)}
        canExpand={canManageBrushing}
        deniedMessage="Only Admin, Production Manager, or Brushing Supervisor can open this section."
      >
        <form className="form-grid" onSubmit={handleAddStockMovement}>
          <label>
            Date
            <input
              type="date"
              value={movementDate}
              onChange={(event) => setMovementDate(event.target.value)}
              disabled={!canManageBrushing}
            />
          </label>
          <label>
            UBR Stock Code
            <select
              value={movementStockCode}
              onChange={(event) => setMovementStockCode(event.target.value)}
              disabled={!canManageBrushing}
            >
              <option value="">Select UBR stock code</option>
              {availableUbrStockCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Movement Type
            <select
              value={movementType}
              onChange={(event) => setMovementType(event.target.value)}
              disabled={!canManageBrushing}
            >
              <option value="issue">Issue to Brushing Line</option>
              <option value="return">Return to Store</option>
            </select>
          </label>
          <label>
            Quantity (kg)
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={movementKg}
              onChange={(event) => setMovementKg(event.target.value)}
              disabled={!canManageBrushing}
            />
          </label>
          <button type="submit" disabled={!canManageBrushing}>
            Save Movement
          </button>
        </form>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>UBR Stock Code</th>
                <th>Type</th>
                <th>Quantity (kg)</th>
                <th>Recorded By</th>
              </tr>
            </thead>
            <tbody>
              {sortedMovements.map((item) => (
                <tr key={item.id}>
                  <td>{formatDisplayDate(item.date)}</td>
                  <td>{item.sourceStockCode}</td>
                  <td>{item.type === 'issue' ? 'Issue' : 'Return'}</td>
                  <td>{item.quantityKg}</td>
                  <td>{item.recordedByName}</td>
                </tr>
              ))}
              {sortedMovements.length === 0 && (
                <tr>
                  <td colSpan="5">No brushing stock movements for the current filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="daily-output"
        title="Record Daily Output"
        isOpen={showDailyOutputEntry}
        onToggle={() => setShowDailyOutputEntry((prev) => !prev)}
        canExpand={canManageBrushing}
        deniedMessage="Only Admin, Production Manager, or Brushing Supervisor can open this section."
      >
        <form className="form-grid" onSubmit={handleAddDailyOutput}>
          <label>
            Date
            <input
              type="date"
              value={outputDate}
              onChange={(event) => setOutputDate(event.target.value)}
              disabled={!canManageBrushing}
            />
          </label>
          <label>
            UBR Stock Code
            <select
              value={outputStockCode}
              onChange={(event) => setOutputStockCode(event.target.value)}
              disabled={!canManageBrushing}
            >
              <option value="">Select UBR stock code</option>
              {availableUbrStockCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
          <label>
            BRS Produced (kg)
            <input
              type="number"
              min="0"
              step="0.1"
              value={brsKgInput}
              onChange={(event) => setBrsKgInput(event.target.value)}
              disabled={!canManageBrushing}
            />
          </label>
          <label>
            TOW Produced (kg)
            <input
              type="number"
              min="0"
              step="0.1"
              value={towKgInput}
              onChange={(event) => setTowKgInput(event.target.value)}
              disabled={!canManageBrushing}
            />
          </label>
          <label>
            Brushing Supervisors (clocked in)
            <div className="checklist">
              {clockedInBrushingSupervisors.map((person) => (
                <label key={person.id} className="check-item">
                  <span>{person.name}</span>
                  <input
                    type="checkbox"
                    checked={selectedSupervisorIds.includes(person.id)}
                    onChange={() => handleSupervisorToggle(person.id)}
                    disabled={!canManageBrushing}
                  />
                </label>
              ))}
            </div>
          </label>
          <label>
            Brushers (clocked in)
            <div className="checklist">
              {clockedInBrushers.map((person) => (
                <label key={person.id} className="check-item">
                  <span>{person.name}</span>
                  <input
                    type="checkbox"
                    checked={selectedBrusherIds.includes(person.id)}
                    onChange={() => handleBrusherToggle(person.id)}
                    disabled={!canManageBrushing}
                  />
                </label>
              ))}
            </div>
          </label>
          <button type="submit" disabled={!canManageBrushing}>
            Save Daily Output
          </button>
        </form>
      </CollapsibleSection>

      {entryStatus && <div className="placeholder">{entryStatus}</div>}

      <CollapsibleSection
        sectionId="daily-summary"
        title="Daily Brushing Summary"
        isOpen={showDailySummary}
        onToggle={() => setShowDailySummary((prev) => !prev)}
        canExpand={canViewBrushing}
        deniedMessage="Only Admin, Production Manager, Brushing Supervisor, or Brusher can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Batch</th>
                <th>UBR Stock Code</th>
                <th>Brushers</th>
                <th>Supervisors</th>
                <th>UBR Used (kg)</th>
                <th>BRS Produced (kg)</th>
                <th>TOW Produced (kg)</th>
                <th>Dust Loss (kg)</th>
                <th>Efficiency (BRS/UBR)</th>
              </tr>
            </thead>
            <tbody>
              {sortedDailyRecords.map((item) => (
                <tr key={item.id}>
                  <td>{formatDisplayDate(item.date)}</td>
                  <td>{normalizeBatchNumber(item.batchNumber)}</td>
                  <td>{item.sourceStockCode}</td>
                  <td>{item.brusherIds.length}</td>
                  <td>{item.supervisorIds.length}</td>
                  <td>{item.ubrUsedKg}</td>
                  <td>{item.brsKg}</td>
                  <td>{item.towKg}</td>
                  <td>{item.dustLossKg}</td>
                  <td>{item.efficiency}</td>
                </tr>
              ))}
              {sortedDailyRecords.length === 0 && (
                <tr>
                  <td colSpan="10">No brushing daily records found for the current filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="attendance"
        title="Employee Attendance Summary"
        isOpen={showAttendanceSummary}
        onToggle={() => setShowAttendanceSummary((prev) => !prev)}
        canExpand={canViewBrushing}
        deniedMessage="Only Admin, Production Manager, Brushing Supervisor, or Brusher can open this section."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Days Worked</th>
                <th>Shifts Worked</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {attendanceRows.map((row) => (
                <Fragment key={row.id}>
                  <tr>
                    <td>{row.name}</td>
                    <td>{row.role}</td>
                    <td>{row.daysWorked}</td>
                    <td>{row.shiftsWorked}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceViewingEmployeeId((prev) => (prev === row.id ? '' : row.id))
                        }
                      >
                        {attendanceViewingEmployeeId === row.id ? 'Hide Record' : 'View Record'}
                      </button>
                    </td>
                  </tr>
                  {attendanceViewingEmployeeId === row.id && (
                    <tr>
                      <td colSpan="5">
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>Date</th>
                                <th>Batch</th>
                                <th>UBR Stock Code</th>
                                <th>Role In Shift</th>
                                <th>UBR Used (kg)</th>
                                <th>BRS (kg)</th>
                                <th>TOW (kg)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sortedDailyRecords
                                .filter(
                                  (item) =>
                                    item.supervisorIds.includes(row.id) || item.brusherIds.includes(row.id),
                                )
                                .map((item) => (
                                  <tr key={`${row.id}-${item.id}`}>
                                    <td>{formatDisplayDate(item.date)}</td>
                                    <td>{normalizeBatchNumber(item.batchNumber)}</td>
                                    <td>{item.sourceStockCode}</td>
                                    <td>
                                      {item.supervisorIds.includes(row.id) ? 'Supervisor' : 'Brusher'}
                                    </td>
                                    <td>{item.ubrUsedKg}</td>
                                    <td>{item.brsKg}</td>
                                    <td>{item.towKg}</td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {attendanceRows.length === 0 && (
                <tr>
                  <td colSpan="5">No brushing attendance records found for the current filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}

function BaleLabel({ baleCode, baleWeightKg }) {
  const bits = buildBarcodeBits(baleCode)
  const barWidth = 2
  const height = 72
  return (
    <div className="placeholder">
      <strong>Bale Label</strong>
      <div>Code: {baleCode}</div>
      <div>Weight: {baleWeightKg} kg</div>
      <svg width={bits.length * barWidth} height={height} role="img" aria-label={`Barcode ${baleCode}`}>
        {bits.split('').map((bit, index) =>
          bit === '1' ? (
            <rect
              key={`${baleCode}-${index}`}
              x={index * barWidth}
              y="0"
              width={barWidth}
              height={height}
              fill="#000"
            />
          ) : null,
        )}
      </svg>
    </div>
  )
}

function BalingPage({
  currentUser,
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  availableLooseStockOptions,
  balingAssignments,
  balingRecords,
  onCreateBales,
  onSaveBalingTeamAssignment,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const [showBaleEntry, setShowBaleEntry] = useState(false)
  const [showAttendanceSummary, setShowAttendanceSummary] = useState(false)
  const [balingDate, setBalingDate] = useState(dateTo)
  const [sourceStockCode, setSourceStockCode] = useState('')
  const [baleWeightKg, setBaleWeightKg] = useState('100')
  const [baleCount, setBaleCount] = useState('1')
  const [entryStatus, setEntryStatus] = useState('')
  const [lastCreatedBaleCode, setLastCreatedBaleCode] = useState('')
  const [attendanceViewingEmployeeId, setAttendanceViewingEmployeeId] = useState('')
  const [teamAssignmentDate, setTeamAssignmentDate] = useState(dateTo)
  const [selectedTeamBalerIds, setSelectedTeamBalerIds] = useState([])
  const [teamAssignmentStatus, setTeamAssignmentStatus] = useState('')

  const canManageBaling = currentUserDataEntryPermissions.has('baling-entry')
  const canViewBaling = canManageBaling || currentUser?.role === 'baler'
  const canAssignBalingTeam = canManageBaling
  const canSubmitBaleEntry =
    canManageBaling && (isAppAdmin(currentUser) || clockedInIds.includes(currentUser?.id))

  const clockedInBalers = employees
    .filter((employee) => employee.role === 'baler' && clockedInIds.includes(employee.id))
    .sort(compareEmployeesByName)

  const filteredBalingAssignments = balingAssignments.filter(
    (assignment) => assignment.date >= dateFrom && assignment.date <= dateTo,
  )
  const teamAssignmentOptions = [...filteredBalingAssignments]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((assignment) => assignment.date)
    .filter((date, index, dates) => dates.indexOf(date) === index)

  useEffect(() => {
    const existing = balingAssignments.find((assignment) => assignment.date === teamAssignmentDate)
    setSelectedTeamBalerIds(existing?.balerIds ?? [])
  }, [teamAssignmentDate, balingAssignments])

  const visibleLooseStockOptions = (
    selectedBatchFilter === 'all'
      ? availableLooseStockOptions
      : availableLooseStockOptions.filter(
          (item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter,
        )
  ).filter((item) => isTraditionalBaleSource(item.stockCode))
  const filteredRecords =
    selectedBatchFilter === 'all'
      ? balingRecords.filter((record) => !record.stockCreationId && record.date >= dateFrom && record.date <= dateTo)
      : balingRecords.filter(
          (record) =>
            !record.stockCreationId && normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
        )
  const sortedRecords = [...filteredRecords].sort((a, b) =>
    a.date === b.date ? b.baleCode.localeCompare(a.baleCode) : b.date.localeCompare(a.date),
  )

  const totalBales = sortedRecords.length
  const totalBaledKg = sortedRecords.reduce((sum, record) => sum + record.baleWeightKg, 0)

  const attendanceRows = Object.values(
    (() => {
      const map = {}
      filteredBalingAssignments.forEach((assignment) => {
        assignment.balerIds.forEach((balerId, index) => {
          if (!map[balerId]) {
            map[balerId] = {
              id: balerId,
              name:
                assignment.balerNames?.[index] ??
                employees.find((employee) => employee.id === balerId)?.name ??
                'Unknown',
              role: 'Baler',
              assignedDays: new Set(),
              bales: 0,
            }
          }
          map[balerId].assignedDays.add(assignment.date)
        })
      })
      filteredRecords.forEach((record) => {
        record.supervisorIds.forEach((id, index) => {
          if (!map[id]) {
            map[id] = {
              id,
              name: record.supervisorNames[index] ?? id,
              role: 'Baling Supervisor',
              assignedDays: new Set(),
              bales: 0,
            }
          }
          map[id].assignedDays.add(record.date)
          map[id].bales += 1
        })
        record.balerIds.forEach((id, index) => {
          if (!map[id]) {
            map[id] = {
              id,
              name: record.balerNames[index] ?? id,
              role: 'Baler',
              assignedDays: new Set(),
              bales: 0,
            }
          }
          map[id].assignedDays.add(record.date)
          map[id].bales += 1
        })
      })
      return map
    })(),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      daysWorked: item.assignedDays.size,
      balesHandled: item.bales,
    }))
    .sort((a, b) => b.balesHandled - a.balesHandled || b.daysWorked - a.daysWorked)

  function handleTeamBalerToggle(balerId) {
    setSelectedTeamBalerIds((prev) =>
      prev.includes(balerId) ? prev.filter((id) => id !== balerId) : [...prev, balerId],
    )
  }

  function handleSaveTeamAssignment(event) {
    event.preventDefault()
    if (!canAssignBalingTeam) {
      setTeamAssignmentStatus('You do not have permission to assign the baling team.')
      return
    }
    if (!teamAssignmentDate) {
      setTeamAssignmentStatus('Select a team date.')
      return
    }
    if (selectedTeamBalerIds.length === 0) {
      setTeamAssignmentStatus('Select at least one clocked-in baler for the team.')
      return
    }
    const balerNames = selectedTeamBalerIds
      .map((id) => employees.find((employee) => employee.id === id)?.name)
      .filter(Boolean)
    onSaveBalingTeamAssignment({
      date: teamAssignmentDate,
      balerIds: selectedTeamBalerIds,
      balerNames,
      assignedById: currentUser?.id ?? '',
      assignedByName: currentUser?.name ?? '',
    })
    setTeamAssignmentStatus('Baling team assignment saved. Attendance summary updated.')
  }

  function handleCreateBales(event) {
    event.preventDefault()
    if (!canManageBaling) {
      setEntryStatus('You do not have permission to create bales.')
      return
    }
    if (!isAppAdmin(currentUser) && !clockedInIds.includes(currentUser?.id)) {
      setEntryStatus('You must be clocked in before creating bales.')
      return
    }
    const weight = Number(baleWeightKg)
    const count = Number(baleCount)
    if (!balingDate || !sourceStockCode || Number.isNaN(weight) || Number.isNaN(count) || weight <= 0 || count <= 0) {
      setEntryStatus('Enter a valid date, source stock code, bale weight, and bale count.')
      return
    }
    const teamAssignment = balingAssignments.find((assignment) => assignment.date === balingDate)
    if (!teamAssignment || teamAssignment.balerIds.length === 0) {
      setEntryStatus('Save a baling team assignment for this date before creating bales.')
      return
    }
    const selectedBalerIds = teamAssignment.balerIds
    const sourceBatchNumber = sourceStockCode.split('-').slice(0, 2).join('-')
    const seriesCode = buildBaleSeriesCode(sourceStockCode, weight)
    let nextSerial = nextBaleSerial(balingRecords, seriesCode)
    const nextRecords = Array.from({ length: count }, () => {
      const baleCode = buildBaleCode(sourceStockCode, weight, nextSerial)
      nextSerial += 1
      return {
        date: balingDate,
        batchNumber: normalizeBatchNumber(sourceBatchNumber),
        machine: getMachineFromStockCode(sourceStockCode),
        sourceStockCode,
        baleWeightKg: Number(weight.toFixed(1)),
        baleSeriesCode: seriesCode,
        baleCode,
        supervisorIds: [currentUser.id],
        supervisorNames: [currentUser.name],
        balerIds: selectedBalerIds,
        balerNames: teamAssignment.balerNames?.length
          ? teamAssignment.balerNames
          : selectedBalerIds
              .map((id) => employees.find((employee) => employee.id === id)?.name)
              .filter(Boolean),
      }
    })
    onCreateBales(nextRecords)
    setLastCreatedBaleCode(nextRecords[nextRecords.length - 1]?.baleCode ?? '')
    setEntryStatus(`${nextRecords.length} bale(s) created successfully by ${currentUser.name}.`)
  }

  return (
    <section className="panel">
      <h2>Baling</h2>
      <p>
        Convert loose fibre stock into coded bales. Print bale labels from the Stock page under Bale
        Inventory.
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
          <h3>Total Bales</h3>
          <p>{totalBales}</p>
        </article>
        <article className="card">
          <h3>Total Baled Fibre</h3>
          <p>{totalBaledKg.toLocaleString()} kg</p>
        </article>
      </div>

      <CollapsibleSection
        sectionId="create"
        title="Create Bales"
        isOpen={showBaleEntry}
        onToggle={() => setShowBaleEntry((prev) => !prev)}
        canExpand={canManageBaling}
        deniedMessage="Only Admin, Production Manager, or Baling Supervisor can open this section."
      >
        <form className="form-grid" onSubmit={handleCreateBales}>
          <label>
            Date
            <input type="date" value={balingDate} onChange={(event) => setBalingDate(event.target.value)} />
          </label>
          <label>
            Source Loose Fibre Stock Code
            <select value={sourceStockCode} onChange={(event) => setSourceStockCode(event.target.value)}>
              <option value="">Select source stock code</option>
              {visibleLooseStockOptions.map((item) => (
                <option key={item.stockCode} value={item.stockCode}>
                  {item.stockCode} ({item.totalKg} kg available)
                </option>
              ))}
            </select>
          </label>
          <label>
            Bale Weight (kg)
            <input
              type="number"
              min="1"
              step="0.1"
              value={baleWeightKg}
              onChange={(event) => setBaleWeightKg(event.target.value)}
            />
          </label>
          <label>
            Number of Bales
            <input
              type="number"
              min="1"
              step="1"
              value={baleCount}
              onChange={(event) => setBaleCount(event.target.value)}
            />
          </label>
          <label>
            Entered By (Supervisor)
            <input
              value={
                canManageBaling
                  ? `${currentUser.name} (${currentUser.id})`
                  : 'You do not have permission to create bales'
              }
              disabled
            />
          </label>
          <button type="submit" disabled={!canSubmitBaleEntry}>
            Create Bale(s)
          </button>
        </form>
        {!canSubmitBaleEntry && canManageBaling && !isAppAdmin(currentUser) ? (
          <div className="placeholder">
            You must be clocked in to create bales. Admin can enter bale data without clocking in.
          </div>
        ) : null}
        <div className="placeholder">
          Balers are taken from the saved team assignment for the selected date. Assign the team in
          the Employee Attendance Summary section below before creating bales.
        </div>
        {entryStatus && <div className="placeholder">{entryStatus}</div>}
        {lastCreatedBaleCode && <BaleLabel baleCode={lastCreatedBaleCode} baleWeightKg={Number(baleWeightKg) || 0} />}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="attendance"
        title="Employee Attendance Summary"
        isOpen={showAttendanceSummary}
        onToggle={() => setShowAttendanceSummary((prev) => !prev)}
        canExpand={canViewBaling}
        deniedMessage="Only Admin, Production Manager, Baling Supervisor, or Baler can open this section."
      >
        {canAssignBalingTeam ? (
          <form className="form-grid" onSubmit={handleSaveTeamAssignment}>
            <label>
              Load saved team assignment
              <select
                value={teamAssignmentOptions.includes(teamAssignmentDate) ? teamAssignmentDate : ''}
                onChange={(event) => {
                  if (event.target.value) {
                    setTeamAssignmentDate(event.target.value)
                  }
                }}
              >
                <option value="">Select saved assignment...</option>
                {teamAssignmentOptions.map((date) => (
                  <option key={date} value={date}>
                    {formatDisplayDate(date)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Team date
              <input
                type="date"
                value={teamAssignmentDate}
                onChange={(event) => setTeamAssignmentDate(event.target.value)}
              />
            </label>
            <label>
              Balers on team (clocked in)
              <div className="checklist">
                {clockedInBalers.map((baler) => (
                  <label key={baler.id} className="check-item">
                    <span>{baler.name}</span>
                    <input
                      type="checkbox"
                      checked={selectedTeamBalerIds.includes(baler.id)}
                      onChange={() => handleTeamBalerToggle(baler.id)}
                    />
                  </label>
                ))}
              </div>
            </label>
            <button type="submit" disabled={!canAssignBalingTeam}>
              Save Team Assignment
            </button>
          </form>
        ) : null}
        {canAssignBalingTeam ? (
          <div className="placeholder">
            At the start of each day, assign the baling team from clocked-in balers. Bales created
            that day are automatically attributed to this team.
          </div>
        ) : null}
        {teamAssignmentStatus ? <div className="placeholder">{teamAssignmentStatus}</div> : null}
        <div className="placeholder">
          Clocked-in Balers today:{' '}
          {clockedInBalers.length > 0 ? clockedInBalers.map((item) => item.name).join(', ') : 'None'}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Days Worked</th>
                <th>Bales Handled</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {attendanceRows.map((row) => (
                <Fragment key={row.id}>
                  <tr>
                    <td>{row.name}</td>
                    <td>{row.role}</td>
                    <td>{row.daysWorked}</td>
                    <td>{row.balesHandled}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceViewingEmployeeId((prev) => (prev === row.id ? '' : row.id))
                        }
                      >
                        {attendanceViewingEmployeeId === row.id ? 'Hide Record' : 'View Record'}
                      </button>
                    </td>
                  </tr>
                  {attendanceViewingEmployeeId === row.id && (
                    <tr>
                      <td colSpan="5">
                        {filteredBalingAssignments.some((assignment) =>
                          assignment.balerIds.includes(row.id),
                        ) ? (
                          <div className="placeholder">
                            Team days:{' '}
                            {filteredBalingAssignments
                              .filter((assignment) => assignment.balerIds.includes(row.id))
                              .map((assignment) => formatDisplayDate(assignment.date))
                              .join(', ')}
                          </div>
                        ) : null}
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>Date</th>
                                <th>Bale Code</th>
                                <th>Source Stock</th>
                                <th>Role In Shift</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sortedRecords
                                .filter(
                                  (record) =>
                                    record.supervisorIds.includes(row.id) || record.balerIds.includes(row.id),
                                )
                                .map((record) => (
                                  <tr key={`${row.id}-${record.id}`}>
                                    <td>{formatDisplayDate(record.date)}</td>
                                    <td>{record.baleCode}</td>
                                    <td>{record.sourceStockCode}</td>
                                    <td>
                                      {record.supervisorIds.includes(row.id) ? 'Supervisor' : 'Baler'}
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {attendanceRows.length === 0 && (
                <tr>
                  <td colSpan="5">No baling attendance records found for the current filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}

function parseSilageIsoDate(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate ?? '')) return null
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date
}

function silageWeekStartKey(isoDate) {
  const date = parseSilageIsoDate(isoDate)
  if (!date) return null
  const weekday = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() - (weekday - 1))
  return date.toISOString().slice(0, 10)
}

function silageBucketKey(isoDate, resolution) {
  if (!parseSilageIsoDate(isoDate)) return null
  if (resolution === 'month') return isoDate.slice(0, 7)
  if (resolution === 'week') return silageWeekStartKey(isoDate)
  return isoDate
}

function formatSilageBucketLabel(key, resolution) {
  if (resolution === 'month') {
    const [year, month] = key.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
  }
  const [year, month, day] = key.split('-').map(Number)
  const formatted = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  return formatted
}

function niceSilageAxisMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const scaled = value / magnitude
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * magnitude
}

function formatSilageKg(value) {
  const fractionDigits = Number.isInteger(value) ? 0 : Math.abs(value) < 1 ? 2 : 1
  return value.toLocaleString('en-GB', { maximumFractionDigits: fractionDigits })
}

function buildSilageProductionBuckets(records, resolution) {
  const totals = new Map()
  records.forEach((record) => {
    const key = silageBucketKey(record.date, resolution)
    if (!key) return
    const current = totals.get(key) ?? { key, kg: 0, bags: 0 }
    current.kg += Number(record.massKg) || 0
    current.bags += 1
    totals.set(key, current)
  })
  return [...totals.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((bucket) => ({
      ...bucket,
      kg: Number(bucket.kg.toFixed(1)),
      label: formatSilageBucketLabel(bucket.key, resolution),
    }))
}

function SilageProductionChart({ buckets }) {
  if (buckets.length === 0) {
    return <div className="placeholder">No silage production for the current filter.</div>
  }

  const yMax = niceSilageAxisMax(Math.max(...buckets.map((bucket) => bucket.kg)))
  const tickCount = 4
  const pad = { top: 28, right: 16, bottom: 84, left: 78 }
  const slotWidth = buckets.length <= 10 ? Math.max(56, 680 / buckets.length) : 52
  const plotWidth = pad.left + pad.right + buckets.length * slotWidth
  const height = 320
  const innerHeight = height - pad.top - pad.bottom
  const barWidth = Math.min(40, slotWidth * 0.55)
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => (yMax / tickCount) * index)

  function yPosition(value) {
    return pad.top + innerHeight - (value / yMax) * innerHeight
  }

  const summary = buckets
    .map((bucket) => `${bucket.label}: ${formatSilageKg(bucket.kg)} kg`)
    .join('; ')

  return (
    <div className="production-chart-scroll">
      <svg
        className="production-chart-svg"
        width={plotWidth}
        height={height}
        viewBox={`0 0 ${plotWidth} ${height}`}
        role="img"
        aria-label={`Silage production in kilograms. ${summary}`}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.left}
              x2={plotWidth - pad.right}
              y1={yPosition(tick)}
              y2={yPosition(tick)}
              stroke="#e2e8f0"
            />
            <text x={pad.left - 8} y={yPosition(tick) + 4} textAnchor="end" fill="#64748b" fontSize="12">
              {formatSilageKg(tick)}
            </text>
          </g>
        ))}
        <text
          x="16"
          y={pad.top + innerHeight / 2}
          fill="#64748b"
          fontSize="12"
          textAnchor="middle"
          transform={`rotate(-90 16 ${pad.top + innerHeight / 2})`}
        >
          kg
        </text>
        {buckets.map((bucket, index) => {
          const slotX = pad.left + index * slotWidth
          const barX = slotX + (slotWidth - barWidth) / 2
          const barY = yPosition(bucket.kg)
          const barHeight = Math.max(yPosition(0) - barY, bucket.kg > 0 ? 2 : 0)
          const labelX = slotX + slotWidth / 2
          const labelY = pad.top + innerHeight + 14
          return (
            <g key={bucket.key}>
              <title>
                {`${bucket.label}: ${formatSilageKg(bucket.kg)} kg, ${bucket.bags} bag${bucket.bags === 1 ? '' : 's'}`}
              </title>
              <rect x={barX} y={barY} width={barWidth} height={barHeight} rx="3" fill="#0b5cad" />
              {slotWidth >= 64 && (
                <text
                  x={barX + barWidth / 2}
                  y={Math.max(barY - 6, 14)}
                  textAnchor="middle"
                  fill="#0f172a"
                  fontSize="11"
                >
                  {formatSilageKg(bucket.kg)}
                </text>
              )}
              <text x={labelX} y={labelY} textAnchor="end" fill="#334155" fontSize="12" transform={`rotate(-40 ${labelX} ${labelY})`}>
                {bucket.label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function SilageProductionPage({
  currentUser,
  currentUserDataEntryPermissions,
  dataEntryPermissionOverrides,
  employees,
  clockedInIds,
  silageRecords,
  onCreateSilageStock,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const [showCreateStock, setShowCreateStock] = useState(false)
  const [showAttendanceRecords, setShowAttendanceRecords] = useState(false)
  const [productionResolution, setProductionResolution] = useState('day')
  const [entryStatus, setEntryStatus] = useState('')
  const [silageDate, setSilageDate] = useState(dateTo)
  const [batchNumber, setBatchNumber] = useState(availableBatches[0] ?? '')
  const [bagMassKg, setBagMassKg] = useState('75')
  const [bagCount, setBagCount] = useState('')
  const [dryMatterPercent, setDryMatterPercent] = useState('35')
  const [selectedSupervisorId, setSelectedSupervisorId] = useState('')

  useEffect(() => {
    if (availableBatches.length === 0) {
      if (batchNumber) setBatchNumber('')
      return
    }
    if (!availableBatches.includes(batchNumber)) {
      setBatchNumber(availableBatches[0])
    }
  }, [availableBatches, batchNumber])

  const canManageSilage = currentUserDataEntryPermissions.has('silage-entry')
  const clockedInSilageEntryStaff = useMemo(
    () =>
      getClockedInEmployeesWithDataEntryPermission(
        employees,
        clockedInIds,
        'silage-entry',
        dataEntryPermissionOverrides,
      ),
    [employees, clockedInIds, dataEntryPermissionOverrides],
  )
  const loggedInSilageActor =
    currentUser &&
    getEffectiveDataEntryPermissions(
      currentUser.id,
      dataEntryPermissionOverrides,
      employees,
    ).has('silage-entry') &&
    (isAppAdmin(currentUser) || clockedInIds.includes(currentUser.id))
      ? currentUser
      : null
  const actingSupervisor = useMemo(() => {
    if (loggedInSilageActor) {
      return loggedInSilageActor
    }
    const selected = employees.find((employee) => employee.id === selectedSupervisorId)
    if (
      selected &&
      clockedInIds.includes(selected.id) &&
      getEffectiveDataEntryPermissions(
        selected.id,
        dataEntryPermissionOverrides,
        employees,
      ).has('silage-entry')
    ) {
      return selected
    }
    if (clockedInSilageEntryStaff.length === 1) {
      return clockedInSilageEntryStaff[0]
    }
    return null
  }, [
    loggedInSilageActor,
    employees,
    selectedSupervisorId,
    clockedInIds,
    dataEntryPermissionOverrides,
    clockedInSilageEntryStaff,
  ])

  useEffect(() => {
    if (loggedInSilageActor) {
      setSelectedSupervisorId(loggedInSilageActor.id)
      return
    }
    if (
      selectedSupervisorId &&
      clockedInSilageEntryStaff.some((employee) => employee.id === selectedSupervisorId)
    ) {
      return
    }
    setSelectedSupervisorId(clockedInSilageEntryStaff[0]?.id ?? '')
  }, [loggedInSilageActor, clockedInSilageEntryStaff, selectedSupervisorId])

  const filteredSilageRecords =
    selectedBatchFilter === 'all'
      ? silageRecords.filter((record) => !record.stockCreationId && record.date >= dateFrom && record.date <= dateTo)
      : silageRecords.filter(
          (record) =>
            !record.stockCreationId && normalizeBatchNumber(record.batchNumber) === selectedBatchFilter,
        )
  const sortedRecords = [...filteredSilageRecords].sort((a, b) =>
    a.date === b.date ? b.bagCode.localeCompare(a.bagCode) : b.date.localeCompare(a.date),
  )
  const totalBags = sortedRecords.length
  const totalSilageKg = sortedRecords.reduce((sum, record) => sum + record.massKg, 0)
  const averageBagMassKg = totalBags > 0 ? Number((totalSilageKg / totalBags).toFixed(1)) : 0
  const productionBuckets = buildSilageProductionBuckets(filteredSilageRecords, productionResolution)
  const productionPeriodLabel =
    productionResolution === 'week' ? 'week' : productionResolution === 'month' ? 'month' : 'day'

  const silageAttendanceRows = Object.values(
    sortedRecords.reduce((map, record) => {
      if (!map[record.supervisorId]) {
        map[record.supervisorId] = {
          id: record.supervisorId,
          name: record.supervisorName,
          role: 'Silage Supervisor',
          dates: new Set(),
          bagsHandled: 0,
        }
      }
      map[record.supervisorId].dates.add(record.date)
      map[record.supervisorId].bagsHandled += 1

      record.operatorIds.forEach((operatorId, index) => {
        if (!map[operatorId]) {
          map[operatorId] = {
            id: operatorId,
            name: record.operatorNames[index] ?? operatorId,
            role: 'Silage Operator',
            dates: new Set(),
            bagsHandled: 0,
          }
        }
        map[operatorId].dates.add(record.date)
        map[operatorId].bagsHandled += 1
      })
      return map
    }, {}),
  )
    .map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      daysWorked: item.dates.size,
      bagsHandled: item.bagsHandled,
      isClockedIn: clockedInIds.includes(item.id),
    }))
    .sort((a, b) => b.bagsHandled - a.bagsHandled)

  function handleCreateSilageBags(event) {
    event.preventDefault()
    if (!canManageSilage) {
      setEntryStatus('You do not have permission to create silage stock.')
      return
    }
    if (!actingSupervisor) {
      setEntryStatus('Select a clocked-in silage supervisor to create stock.')
      return
    }
    if (!isAppAdmin(actingSupervisor) && !clockedInIds.includes(actingSupervisor.id)) {
      setEntryStatus('The selected supervisor must be clocked in before creating stock.')
      return
    }
    const mass = Number(bagMassKg)
    const count = Number(bagCount)
    const dm = normalizeSilageDryMatterPercent(dryMatterPercent)
    if (!silageDate || !batchNumber || Number.isNaN(mass) || Number.isNaN(count) || mass <= 0 || count <= 0) {
      setEntryStatus('Enter a valid date, batch number, bag mass, and bag count.')
      return
    }
    const seriesCode = buildSilageSeriesCode(normalizeBatchNumber(batchNumber), mass, dm)
    let nextSerial = nextSilageSerial(silageRecords, seriesCode)
    const operatorIds = employees
      .filter(
        (employee) =>
          employee.role === 'silage-operator' && clockedInIds.includes(employee.id),
      )
      .sort(compareEmployeesByName)
      .map((employee) => employee.id)
    const operatorNames = operatorIds
      .map((id) => employees.find((employee) => employee.id === id)?.name)
      .filter(Boolean)
    const normalizedBatch = normalizeBatchNumber(batchNumber)
    const nextRecords = Array.from({ length: count }, () => {
      const bagCode = buildSilageBagCode(normalizedBatch, mass, nextSerial, dm)
      nextSerial += 1
      return {
        date: silageDate,
        batchNumber: normalizedBatch,
        massKg: Number(mass.toFixed(1)),
        dryMatterPercent: dm,
        bagCode,
        supervisorId: actingSupervisor.id,
        supervisorName: actingSupervisor.name,
        operatorIds,
        operatorNames,
      }
    })
    onCreateSilageStock(nextRecords)
    setEntryStatus(
      `${nextRecords.length} silage bag(s) created successfully. Print labels from the Stock page.`,
    )
    setBagCount('')
  }

  return (
    <section className="panel">
      <h2>Silage Production</h2>
      <p>
        Register silage bagging output after dewatering and sun-drying. Print bale labels from the
        Stock page.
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
          <h3>Total Silage Bags</h3>
          <p>{totalBags}</p>
        </article>
        <article className="card">
          <h3>Total Silage Stock</h3>
          <p>{totalSilageKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average Bag Mass</h3>
          <p>{averageBagMassKg.toLocaleString()} kg</p>
        </article>
      </div>

      <section className="production-chart">
        <div className="production-chart-header">
          <div>
            <h3>Silage production</h3>
            <p>
              Bagged mass from the records in the current batch and date filters. In week view each bar
              is labelled with its Monday and runs through Sunday. Week and month bars include only bags
              inside the current date filter.
            </p>
          </div>
          <label>
            Resolution
            <select
              value={productionResolution}
              onChange={(event) => setProductionResolution(event.target.value)}
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </label>
        </div>
        <SilageProductionChart buckets={productionBuckets} />
        {productionBuckets.length > 0 && (
          <p className="production-chart-note">
            {formatSilageKg(productionBuckets.reduce((sum, bucket) => sum + bucket.kg, 0))} kg across{' '}
            {productionBuckets.length} {productionPeriodLabel}
            {productionBuckets.length === 1 ? '' : 's'}. Hover a bar for the bag count.
          </p>
        )}
      </section>

      <CollapsibleSection
        sectionId="create"
        title="Create Silage Stock"
        isOpen={showCreateStock}
        onToggle={() => setShowCreateStock((prev) => !prev)}
        canExpand={canManageSilage}
        deniedMessage="Only Admin, Production Manager, or Silage Supervisor can open this section."
      >
        <form className="form-grid" onSubmit={handleCreateSilageBags}>
          <label>
            Date of Bagging
            <input type="date" value={silageDate} onChange={(event) => setSilageDate(event.target.value)} />
          </label>
          <label>
            Leaf Batch Number
            <select value={batchNumber} onChange={(event) => setBatchNumber(event.target.value)}>
              <option value="">Select batch</option>
              {availableBatches.map((batch) => (
                <option key={batch} value={batch}>
                  {batch}
                </option>
              ))}
            </select>
          </label>
          <label>
            Dry matter (DM)
            <select
              value={dryMatterPercent}
              onChange={(event) => setDryMatterPercent(event.target.value)}
            >
              {SILAGE_DRY_MATTER_OPTIONS.map((option) => (
                <option key={option} value={String(option)}>
                  {option}%
                </option>
              ))}
            </select>
          </label>
          <label>
            Bag Mass (kg)
            <input
              type="number"
              min="1"
              step="0.1"
              value={bagMassKg}
              onChange={(event) => setBagMassKg(event.target.value)}
            />
          </label>
          <label>
            Number of Bags
            <input
              type="number"
              min="1"
              step="1"
              value={bagCount}
              onChange={(event) => setBagCount(event.target.value)}
              placeholder="e.g. 20"
            />
          </label>
          <label>
            Entered By (Silage Supervisor)
            {loggedInSilageActor ? (
              <input
                value={`${loggedInSilageActor.name} (${loggedInSilageActor.id})`}
                disabled
              />
            ) : (
              <select
                value={selectedSupervisorId}
                onChange={(event) => setSelectedSupervisorId(event.target.value)}
              >
                <option value="">Select supervisor (clocked in)</option>
                {clockedInSilageEntryStaff.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            )}
          </label>
          <button type="submit" disabled={!actingSupervisor}>
            Create Silage Stock
          </button>
        </form>
        {!actingSupervisor && canManageSilage ? (
          <div className="placeholder">
            A clocked-in employee with silage entry permission must be selected before stock can be
            created.
          </div>
        ) : null}
        <p className="helper-text">
          If two bag sizes are produced on the same day, save the first size, then submit a second
          entry for the other size.
        </p>
        {entryStatus && <div className="placeholder">{entryStatus}</div>}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="attendance"
        title="Silage Attendance Records"
        isOpen={showAttendanceRecords}
        onToggle={() => setShowAttendanceRecords((prev) => !prev)}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Attendance Status</th>
                <th>Days Worked</th>
                <th>Bags Handled</th>
              </tr>
            </thead>
            <tbody>
              {silageAttendanceRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.role}</td>
                  <td>{row.isClockedIn ? 'Present (Clocked In)' : 'Not Clocked In'}</td>
                  <td>{row.daysWorked}</td>
                  <td>{row.bagsHandled}</td>
                </tr>
              ))}
              {silageAttendanceRows.length === 0 && (
                <tr>
                  <td colSpan="5">No silage attendance records found for the current filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}

function StockDeleteConfirmMessage({ plan }) {
  const text = describeStockDeleteConfirm(plan)
  const code = plan.stockCode
  const index = text.indexOf(code)
  if (index < 0) {
    return text
  }
  return (
    <>
      {text.slice(0, index)}
      <strong>{code}</strong>
      {text.slice(index + code.length)}
    </>
  )
}

function StockPage({
  currentUser,
  employees,
  dataEntryPermissionOverrides,
  dryingRecords,
  brushingStockMovements,
  brushingDailyRecords,
  purificationRuns = [],
  purificationReceipts,
  cuttingRecords = [],
  cardingShifts = [],
  stockCreations = [],
  stockDeletions = [],
  balingRecords,
  silageRecords,
  invoiceStockIssues,
  invoiceDocuments,
  onDeleteBaledStock,
  onDeleteSilageStock,
  onDeleteLooseStock,
  onUndoStockDeletion,
  onApplyStockLineDelete,
  onCreateStock,
  onDeleteStockCreation,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const [baleLabelRanges, setBaleLabelRanges] = useState({})
  const [baleLabelStatus, setBaleLabelStatus] = useState('')
  const [silageLabelDialog, setSilageLabelDialog] = useState(null)
  const [stockDeleteDialog, setStockDeleteDialog] = useState(null)
  const [looseDeleteDialog, setLooseDeleteDialog] = useState(null)
  const [showStockMovements, setShowStockMovements] = useState(false)
  const [showCreateStock, setShowCreateStock] = useState(false)
  const [createStockForm, setCreateStockForm] = useState({
    date: dateTo,
    stockForm: 'Loose',
    batchNumber: '',
    grade: 'UBR',
    fibreLength: '',
    quantityKg: '',
    baleWeightKg: '',
    baleCount: '',
    massKg: '',
    dryMatterPercent: '35',
    baleWeights: '',
    note: '',
  })
  const [createStockStatus, setCreateStockStatus] = useState('')
  const canDeleteStockRecords = canDeleteStock(currentUser, dataEntryPermissionOverrides, employees)
  const canCreateStockRecords = canCreateStock(currentUser, dataEntryPermissionOverrides, employees)
  const showAbsoluteStock = selectedBatchFilter === 'absolute'
  const stockCreationList = stockCreations ?? []
  const filteredStockCreations = showAbsoluteStock
    ? stockCreationList
    : selectedBatchFilter === 'all'
      ? stockCreationList.filter((item) => item.date >= dateFrom && item.date <= dateTo)
      : stockCreationList.filter(
          (item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter,
        )
  const batchScoped = (rows) =>
    showAbsoluteStock || selectedBatchFilter === 'all'
      ? rows
      : rows.filter((row) => normalizeBatchNumber(row.batchNumber) === selectedBatchFilter)

  const stockRows = batchScoped(
    computeAbsoluteStockCatalog({
      dryingRecords,
      brushingStockMovements,
      brushingDailyRecords,
      balingRecords,
      silageRecords,
      invoiceStockIssues,
      purificationRuns,
      cardingShifts,
      purificationReceipts,
      cuttingRecords,
      stockCreations,
      stockDeletions,
    }),
  )
  const totalAvailableKg = Number(stockRows.reduce((sum, row) => sum + row.totalKg, 0).toFixed(1))
  const stockSummary = summarizeStockDashboard(stockRows)
  const cutSummary = summarizeCutDashboard(stockRows)
  const cardedSummary = summarizeCardedDashboard(stockRows)
  const fibreSentForDryingKg = summarizeFibreSentForDrying(purificationRuns)

  const stockMovements = useMemo(() => {
    const allMovements = buildStockMovements({
      dryingRecords,
      brushingStockMovements,
      brushingDailyRecords,
      balingRecords,
      silageRecords,
      invoiceStockIssues,
      invoiceDocuments,
      purificationRuns,
      purificationReceipts,
      cuttingRecords,
      cardingShifts,
      stockCreations,
      stockDeletions,
    })
    return allMovements.filter((movement) => {
      if (showAbsoluteStock) {
        return true
      }
      if (selectedBatchFilter === 'all') {
        return movement.date >= dateFrom && movement.date <= dateTo
      }
      const batch = normalizeBatchNumber(
        movement.stockCode?.split('-').slice(0, 2).join('-') ?? '',
      )
      return batch === selectedBatchFilter
    })
  }, [
    dryingRecords,
    brushingStockMovements,
    brushingDailyRecords,
    balingRecords,
    silageRecords,
    invoiceStockIssues,
    invoiceDocuments,
    purificationRuns,
    purificationReceipts,
    cuttingRecords,
    cardingShifts,
    stockCreations,
    stockDeletions,
    showAbsoluteStock,
    selectedBatchFilter,
    dateFrom,
    dateTo,
  ])

  function updateBaleLabelRange(baleSeriesCode, field, value) {
    setBaleLabelRanges((prev) => ({
      ...prev,
      [baleSeriesCode]: {
        ...(prev[baleSeriesCode] ?? {}),
        [field]: value,
      },
    }))
  }

  function heldSerialsForRow(row) {
    if (row.stockForm === 'Baled') {
      return heldSerials(annotateBaleRecords(balingRecords, row.stockCode))
    }
    if (row.stockForm === 'Silage') {
      return heldSerials(annotateSilageRecords(silageRecords, row.stockCode))
    }
    return []
  }

  function rangeForStockRow(row) {
    return resolveSerialRangeInput(baleLabelRanges[row.stockCode], heldSerialsForRow(row))
  }

  function handleSerialInputChange(stockCode, field, value, held) {
    if (value === '') {
      updateBaleLabelRange(stockCode, field, '')
      setBaleLabelStatus('')
      return
    }
    if (!serialInputIsPrefix(value, held)) {
      const bound = field === 'start' ? held[0] : held[held.length - 1]
      const label = field === 'start' ? 'Start' : 'End'
      setBaleLabelStatus(
        `${label} must be an on-hand number (${formatSerialRanges(held) || 'none'}).${
          bound != null ? ` First available is ${held[0]}, last is ${held[held.length - 1]}.` : ''
        }`,
      )
      return
    }
    updateBaleLabelRange(stockCode, field, value)
    setBaleLabelStatus('')
  }

  function handleSerialInputBlur(stockCode, field, held) {
    const stored = baleLabelRanges[stockCode]?.[field]
    if (stored === undefined || stored === '') {
      return
    }
    const snapped = snapToHeldSerial(stored, held, field)
    if (snapped !== String(stored) && snapped !== String(Number(stored))) {
      updateBaleLabelRange(stockCode, field, snapped)
      const label = field === 'start' ? 'Start' : 'End'
      setBaleLabelStatus(`${label} ${stored} is not on hand. Using ${snapped}.`)
      return
    }
    if (snapped !== stored) {
      updateBaleLabelRange(stockCode, field, snapped)
    }
  }

  function handlePrintBaleSeriesLabels(baleSeriesCode) {
    const held = heldSerials(annotateBaleRecords(balingRecords, baleSeriesCode))
    const range = resolveSerialRangeInput(baleLabelRanges[baleSeriesCode], held)
    const result = matchBaleLabelRange(balingRecords, baleSeriesCode, range.start, range.end)
    if (!result.ok) {
      setBaleLabelStatus(result.message)
      return
    }

    printBaleLabelsPdf(
      result.records,
      `bale-labels-${baleSeriesCode}-${result.start}-${result.end}.pdf`,
    )
    setBaleLabelStatus(describeLabelRangeStatus(result, baleSeriesCode, 'bale'))
  }

  function handlePrintSilageSeriesLabels(seriesCode) {
    const held = heldSerials(annotateSilageRecords(silageRecords, seriesCode))
    const range = resolveSerialRangeInput(baleLabelRanges[seriesCode], held)
    const result = matchSilageLabelRange(silageRecords, seriesCode, range.start, range.end)
    if (!result.ok) {
      setBaleLabelStatus(result.message)
      return
    }

    setSilageLabelDialog({
      seriesCode,
      records: result.records,
      start: result.start,
      end: result.end,
      missingSerials: result.missingSerials,
      baggingDate: new Date().toISOString().slice(0, 10),
    })
  }

  function confirmSilageLabelPrint() {
    if (!silageLabelDialog?.baggingDate) {
      setBaleLabelStatus('Enter the bagging date before printing silage labels.')
      return
    }
    const { seriesCode, records, start, end, baggingDate, missingSerials } = silageLabelDialog
    printSilageLabelsPdf(
      records,
      `silage-labels-${seriesCode}-${start}-${end}.pdf`,
      baggingDate,
    )
    setBaleLabelStatus(
      describeLabelRangeStatus(
        { ok: true, records, start, end, missingSerials },
        seriesCode,
        'bag',
      ),
    )
    setSilageLabelDialog(null)
  }

  function rowSupportsLabelPrinting(row) {
    return row.stockForm === 'Baled' || row.stockForm === 'Silage'
  }

  function handlePrintRowLabels(row) {
    if (row.stockForm === 'Silage') {
      handlePrintSilageSeriesLabels(row.stockCode)
      return
    }
    handlePrintBaleSeriesLabels(row.stockCode)
  }

  function openLooseStockDeleteDialog(row) {
    if (row.stockForm !== 'Loose' || !isLooseFibreStockCode(row.stockCode)) {
      setBaleLabelStatus('Only loose fibre stock lines can be deleted by weight.')
      return
    }
    setLooseDeleteDialog({
      stockCode: row.stockCode,
      onHandKg: Number(row.totalKg) || 0,
      quantityKg: String(Number(row.totalKg) || ''),
      date: dateTo,
      note: '',
    })
  }

  function confirmLooseStockDelete() {
    if (!looseDeleteDialog) {
      return
    }
    const result = onDeleteLooseStock?.({
      stockCode: looseDeleteDialog.stockCode,
      quantityKg: looseDeleteDialog.quantityKg,
      date: looseDeleteDialog.date,
      note: looseDeleteDialog.note,
    })
    setBaleLabelStatus(result?.message ?? '')
    if (result?.ok) {
      setLooseDeleteDialog(null)
    }
  }

  function openStockDeleteDialog(row) {
    if (row.stockForm === 'Loose') {
      openLooseStockDeleteDialog(row)
      return
    }
    const range = rangeForStockRow(row)
    const plan = planStockLineDelete({
      stockForm: row.stockForm,
      stockCode: row.stockCode,
      silageRecords,
      balingRecords,
      start: range.start,
      end: range.end,
    })
    if (!plan.ok) {
      setBaleLabelStatus(plan.message)
      return
    }
    setStockDeleteDialog(plan)
  }

  function confirmStockDelete() {
    if (!stockDeleteDialog) {
      return
    }
    const result = onApplyStockLineDelete
      ? onApplyStockLineDelete(stockDeleteDialog)
      : stockDeleteDialog.stockForm === 'Silage'
        ? onDeleteSilageStock(
            stockDeleteDialog.stockCode,
            stockDeleteDialog.start,
            stockDeleteDialog.end,
          )
        : onDeleteBaledStock(
            stockDeleteDialog.stockCode,
            stockDeleteDialog.start,
            stockDeleteDialog.end,
          )
    setBaleLabelStatus(result.message)
    setStockDeleteDialog(null)
  }

  function updateCreateStockForm(field, value) {
    setCreateStockForm((prev) => {
      const next = { ...prev, [field]: value }
      if (field === 'stockForm' && value === 'Baled' && !BALED_STOCK_GRADES.includes(next.grade)) {
        next.grade = 'UBR'
      }
      if (field === 'stockForm' && value === 'Loose' && !LOOSE_STOCK_GRADES.includes(next.grade)) {
        next.grade = 'UBR'
      }
      return next
    })
  }

  function handleSubmitCreateStock(event) {
    event.preventDefault()
    const result = onCreateStock?.({
      ...createStockForm,
      baleWeights: String(createStockForm.baleWeights)
        .split(/[\s,]+/)
        .filter(Boolean),
    })
    setCreateStockStatus(result?.message ?? '')
    if (!result?.ok) {
      return
    }
    setCreateStockForm((prev) => ({
      ...prev,
      quantityKg: '',
      baleCount: '',
      baleWeights: '',
      note: '',
    }))
  }

  function handleRemoveCreatedStock(creation) {
    const confirmed = window.confirm(
      `Remove ${creation.quantityKg} kg of created stock ${creation.stockCode}?`,
    )
    if (!confirmed) {
      return
    }
    const result = onDeleteStockCreation?.(creation.id)
    setCreateStockStatus(result?.message ?? '')
  }

  const createStockPreview = normalizeStockCreation({
    ...createStockForm,
    baleWeights: String(createStockForm.baleWeights)
      .split(/[\s,]+/)
      .filter(Boolean),
  })
  const createPreviewBeforeKg =
    !createStockPreview.error && createStockPreview.value.stockForm === 'Loose'
      ? looseOnHandKg(stockRows, createStockPreview.value.stockCode)
      : null
  const createPreviewAfterKg =
    createPreviewBeforeKg == null
      ? null
      : projectLooseOnHandAfterCreate(createPreviewBeforeKg, createStockPreview.value.quantityKg)
  const visibleCreations = [...filteredStockCreations].sort((a, b) =>
    a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date),
  )
  const stockDeletionList = stockDeletions ?? []
  const filteredStockDeletions = showAbsoluteStock
    ? stockDeletionList
    : selectedBatchFilter === 'all'
      ? stockDeletionList.filter((item) => item.date >= dateFrom && item.date <= dateTo)
      : stockDeletionList.filter(
          (item) => normalizeBatchNumber(item.batchNumber) === selectedBatchFilter,
        )
  const visibleDeletions = [...filteredStockDeletions].sort((a, b) =>
    a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date),
  )

  function handleRestoreDeletedStock(deletion) {
    const confirmed = window.confirm(
      `Restore ${deletion.quantityKg} kg of deleted stock ${deletion.stockCode}?`,
    )
    if (!confirmed) {
      return
    }
    const result = onUndoStockDeletion?.(deletion.id)
    setCreateStockStatus(result?.message ?? '')
  }

  return (
    <section className="panel">
      <h2>Stock</h2>
      <>
      <h3>Stock summary</h3>
      <div className="kpi-grid" aria-label="Stock summary">
        {STOCK_DASHBOARD_CATEGORIES.map((category) => (
          <article className="card" key={category.key}>
            <h3>{category.label}</h3>
            <p>{stockSummary[category.key].toLocaleString()} kg</p>
          </article>
        ))}
        {cutSummary.map((item) => (
          <article className="card" key={item.key}>
            <h3>{item.label}</h3>
            <p>{item.totalKg.toLocaleString()} kg</p>
          </article>
        ))}
        {cardedSummary.map((item) => (
          <article className="card" key={item.key}>
            <h3>{item.label}</h3>
            <p>{item.totalKg.toLocaleString()} kg</p>
          </article>
        ))}
        <article className="card">
          <h3>Sent for drying</h3>
          <p>{fibreSentForDryingKg.toLocaleString()} kg</p>
        </article>
      </div>
      <p className="inline-hint">
        Quantities are the fibre still on hand, from the whole history. Created stock still counts
        when production already used more of that code than was dried. Choosing a date range
        filters the movement list only, so fibre received or weighed outside those dates stays in
        stock. Choose a batch to limit the table to that batch. Sent for drying is reactor input
        from runs that still need a dried weight; when that weight is recorded, the full input from
        the run leaves this total (not the dried output kilograms).
      </p>
      <p>
        Loose stock codes (for example 2026-024-BRS) show fibre not yet baled. Fibre from every
        decorticator in a batch is kept together. Baled series codes (for example 2026-024-BRS-100)
        show completed bales of that weight. Silage series codes (for example 2026-000-SLG35-050)
        show bagged silage stock. Individual bag labels append a four-digit serial (for example
        2026-000-SLG35-050-0001). Purified fibre uses grade PUR (for example 2026-024-PUR). Carded
        bales share a root code: 2026-024-CAR40-86 and 2026-024-CAR40-84 are listed together as
        2026-024-CAR40. The summary cards add every batch of the same length, so CAR40 is one
        total. Fibre received for purification is held as PPUR for the batch (for example
        2026-024-PPUR). Cut fibre is the length grade, for example 2026-024-CUT40, and that is
        what carding uses. The summary cards add every batch of the same cut length, so CUT40 is
        one total.
      </p>
      </>

      <div className="form-grid">
        <label>
          Batch Filter
          <select
            value={selectedBatchFilter}
            onChange={(event) => onSelectedBatchFilterChange(event.target.value)}
          >
            <option value="absolute">All stock on hand</option>
            <option value="all">Movements in the date range</option>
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

      {canCreateStockRecords || canDeleteStockRecords ? (
        <CollapsibleSection
          sectionId="create"
          title={canCreateStockRecords ? 'Create stock' : 'Deleted loose fibre'}
          isOpen={showCreateStock}
          onToggle={() => setShowCreateStock((open) => !open)}
        >
          {canCreateStockRecords ? (
            <>
          <p className="inline-hint">
            Adds stock directly. It is not a production record. Use it for an opening balance or a
            correction. Cut fibre must be <strong>Loose fibre</strong> with grade CUT and the length
            in millimetres (for example CUT at 40 mm → 2026-027-CUT40). Carded bales are CAR stock,
            not CUT — do not use Carded when correcting cut fibre on hand.
          </p>
          <form className="form-grid" onSubmit={handleSubmitCreateStock}>
            <label>
              Date
              <input
                type="date"
                value={createStockForm.date}
                onChange={(event) => updateCreateStockForm('date', event.target.value)}
                required
              />
            </label>
            <label>
              Stock form
              <select
                value={createStockForm.stockForm}
                onChange={(event) => updateCreateStockForm('stockForm', event.target.value)}
              >
                <option value="Loose">Loose fibre</option>
                <option value="Baled">Baled fibre</option>
                <option value="Carded">Carded bales</option>
                <option value="Silage">Silage bags</option>
              </select>
            </label>
            <label>
              Batch
              <input
                value={createStockForm.batchNumber}
                onChange={(event) => updateCreateStockForm('batchNumber', event.target.value)}
                placeholder="2026-024"
                list="create-stock-batches"
                required
              />
              <datalist id="create-stock-batches">
                {availableBatches.map((batch) => (
                  <option key={batch} value={batch} />
                ))}
              </datalist>
            </label>
            {createStockForm.stockForm === 'Loose' || createStockForm.stockForm === 'Baled' ? (
              <label>
                Grade
                <select
                  value={createStockForm.grade}
                  onChange={(event) => updateCreateStockForm('grade', event.target.value)}
                >
                  {(createStockForm.stockForm === 'Baled' ? BALED_STOCK_GRADES : LOOSE_STOCK_GRADES).map(
                    (grade) => (
                      <option key={grade} value={grade}>
                        {grade === 'CUT' ? 'Cut fibre (CUT)' : grade}
                      </option>
                    ),
                  )}
                </select>
              </label>
            ) : null}
            {createStockForm.stockForm === 'Carded' ||
            (createStockForm.stockForm === 'Loose' && createStockForm.grade === 'CUT') ? (
              <label>
                Fibre length (mm)
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={createStockForm.fibreLength}
                  onChange={(event) => updateCreateStockForm('fibreLength', event.target.value)}
                />
              </label>
            ) : null}
            {createStockForm.stockForm === 'Loose' ? (
              <label>
                Kilograms
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={createStockForm.quantityKg}
                  onChange={(event) => updateCreateStockForm('quantityKg', event.target.value)}
                />
              </label>
            ) : null}
            {createStockForm.stockForm === 'Loose' && createStockForm.grade === 'CUT' ? (
              <p className="inline-hint full-width">
                This adds loose cut fibre by weight. It is not a carded bale and does not create CAR
                stock.
              </p>
            ) : null}
            {createStockForm.stockForm === 'Baled' ? (
              <>
                <label>
                  Weight of each bale (kg)
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={createStockForm.baleWeightKg}
                    onChange={(event) => updateCreateStockForm('baleWeightKg', event.target.value)}
                  />
                </label>
                <label>
                  Number of bales
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={createStockForm.baleCount}
                    onChange={(event) => updateCreateStockForm('baleCount', event.target.value)}
                  />
                </label>
              </>
            ) : null}
            {createStockForm.stockForm === 'Carded' ? (
              <label className="full-width">
                Bale weights (kg)
                <textarea
                  rows="3"
                  value={createStockForm.baleWeights}
                  placeholder="86, 84, 90"
                  onChange={(event) => updateCreateStockForm('baleWeights', event.target.value)}
                />
              </label>
            ) : null}
            {createStockForm.stockForm === 'Silage' ? (
              <>
                <label>
                  Dry matter
                  <select
                    value={createStockForm.dryMatterPercent}
                    onChange={(event) => updateCreateStockForm('dryMatterPercent', event.target.value)}
                  >
                    <option value="35">35%</option>
                    <option value="25">25%</option>
                  </select>
                </label>
                <label>
                  Weight of each bag (kg)
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={createStockForm.massKg}
                    onChange={(event) => updateCreateStockForm('massKg', event.target.value)}
                  />
                </label>
                <label>
                  Number of bags
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={createStockForm.baleCount}
                    onChange={(event) => updateCreateStockForm('baleCount', event.target.value)}
                  />
                </label>
              </>
            ) : null}
            <label className="full-width">
              Note
              <input
                value={createStockForm.note}
                onChange={(event) => updateCreateStockForm('note', event.target.value)}
                placeholder="Optional"
              />
            </label>
            <p className="inline-hint">
              {createStockPreview.error
                ? createStockPreview.error
                : createPreviewAfterKg == null
                  ? `This will add ${createStockPreview.value.quantityKg} kg as ${createStockPreview.value.stockCode}.`
                  : `This will add ${createStockPreview.value.quantityKg} kg as ${createStockPreview.value.stockCode}. On hand for that code: ${createPreviewBeforeKg.toLocaleString()} → ${createPreviewAfterKg.toLocaleString()} kg.`}
            </p>
            <div className="record-edit-actions">
              <button type="submit">Create stock</button>
            </div>
          </form>
          {createStockStatus ? <div className="placeholder">{createStockStatus}</div> : null}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Form</th>
                  <th>Stock code</th>
                  <th>kg</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleCreations.map((creation) => (
                  <tr key={creation.id}>
                    <td>{formatDisplayDate(creation.date)}</td>
                    <td>{creation.stockForm}</td>
                    <td>{creation.stockCode}</td>
                    <td>{creation.quantityKg}</td>
                    <td>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleRemoveCreatedStock(creation)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleCreations.length === 0 ? (
                  <tr>
                    <td colSpan="5">No stock has been created in this view.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
            </>
          ) : null}
          {canDeleteStockRecords ? (
            <>
          <h3>Deleted loose fibre</h3>
          <p className="inline-hint">
            Write-offs from the stock table. Restoring a row puts those kilograms back on hand.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Stock code</th>
                  <th>kg</th>
                  <th>Note</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleDeletions.map((deletion) => (
                  <tr key={deletion.id}>
                    <td>{formatDisplayDate(deletion.date)}</td>
                    <td>{deletion.stockCode}</td>
                    <td>{deletion.quantityKg}</td>
                    <td>{deletion.note || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleRestoreDeletedStock(deletion)}
                      >
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleDeletions.length === 0 ? (
                  <tr>
                    <td colSpan="5">No loose fibre has been deleted in this view.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
            </>
          ) : null}
        </CollapsibleSection>
      ) : null}

      <>
      <div className="kpi-grid">
        <article className="card">
          <h3>Total Fibre Available</h3>
          <p>{totalAvailableKg.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Active Stock Codes</h3>
          <p>{stockRows.length}</p>
        </article>
      </div>

      <p className="inline-hint">
        Start and end are bag or bale numbers still on hand, not kilograms. They default to the
        first and last serial in stock; numbers already used or broken cannot be entered. If a
        chosen range still has a gap in the middle, the confirm dialog names it. Clear both fields
        to delete the whole line still on hand.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Stock Code</th>
              <th>Total Available (kg)</th>
              <th>Bales / bags</th>
              <th>Start #</th>
              <th>End #</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {stockRows.map((row) => {
              const held = rowSupportsLabelPrinting(row) ? heldSerialsForRow(row) : []
              const range = rowSupportsLabelPrinting(row)
                ? resolveSerialRangeInput(baleLabelRanges[row.stockCode], held)
                : { start: '', end: '' }
              const listId = `on-hand-serials-${row.stockForm}-${row.stockCode}`
              const minSerial = held[0]
              const maxSerial = held[held.length - 1]
              return (
              <tr key={`${row.stockForm}-${row.stockCode}`}>
                <td>{row.stockCode}</td>
                <td>{row.totalKg.toLocaleString()}</td>
                <td>
                  {row.stockForm === 'Carded' || rowSupportsLabelPrinting(row) ? row.quantityLabel : '—'}
                </td>
                <td>
                  {rowSupportsLabelPrinting(row) ? (
                    <>
                      <input
                        type="number"
                        min={minSerial ?? 1}
                        max={maxSerial ?? undefined}
                        step="1"
                        className="table-inline-input"
                        list={listId}
                        value={range.start}
                        onChange={(event) =>
                          handleSerialInputChange(row.stockCode, 'start', event.target.value, held)
                        }
                        onBlur={() => handleSerialInputBlur(row.stockCode, 'start', held)}
                        placeholder={minSerial != null ? String(minSerial) : '1'}
                        aria-label={`Start bag or bale number for ${row.stockCode}`}
                      />
                      <datalist id={listId}>
                        {held.map((serial) => (
                          <option key={serial} value={serial} />
                        ))}
                      </datalist>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {rowSupportsLabelPrinting(row) ? (
                    <input
                      type="number"
                      min={minSerial ?? 1}
                      max={maxSerial ?? undefined}
                      step="1"
                      className="table-inline-input"
                      list={listId}
                      value={range.end}
                      onChange={(event) =>
                        handleSerialInputChange(row.stockCode, 'end', event.target.value, held)
                      }
                      onBlur={() => handleSerialInputBlur(row.stockCode, 'end', held)}
                      placeholder={maxSerial != null ? String(maxSerial) : ''}
                      aria-label={`End bag or bale number for ${row.stockCode}`}
                    />
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {rowSupportsLabelPrinting(row) ? (
                    <>
                      <button type="button" onClick={() => handlePrintRowLabels(row)}>
                        Print labels
                      </button>
                      {canDeleteStockRecords ? (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => openStockDeleteDialog(row)}
                        >
                          Delete stock
                        </button>
                      ) : null}
                    </>
                  ) : row.stockForm === 'Loose' && canDeleteStockRecords ? (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => openLooseStockDeleteDialog(row)}
                    >
                      Delete stock
                    </button>
                  ) : null}
                </td>
              </tr>
              )
            })}
            {stockRows.length === 0 && (
              <tr>
                <td colSpan="6">No stock generated for the current filter.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {baleLabelStatus ? (
        <p
          className={
            /^(Deleted|Generated)\b/.test(baleLabelStatus)
              ? 'inline-hint'
              : 'inline-hint status-error'
          }
        >
          {baleLabelStatus}
        </p>
      ) : null}
      </>

      <CollapsibleSection
        sectionId="movements"
        title="Stock movements"
        isOpen={showStockMovements}
        onToggle={() => setShowStockMovements((open) => !open)}
      >
        <p className="inline-hint">
          Additions and removals across drying, brushing, baling, silage, sales, stock created on
          this page, and loose fibre deleted from this page. Sales cite the invoice number that took
          stock away.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Stock code</th>
                <th>Form</th>
                <th>Direction</th>
                <th>Quantity (kg)</th>
                <th>Source</th>
                <th>Detail</th>
                <th>Invoice / reference</th>
              </tr>
            </thead>
            <tbody>
              {stockMovements.map((movement) => (
                <tr key={movement.id}>
                  <td>{formatDisplayDate(movement.date)}</td>
                  <td>{movement.stockCode}</td>
                  <td>{movement.stockForm}</td>
                  <td>{movement.direction === 'in' ? 'In (+)' : 'Out (−)'}</td>
                  <td>
                    {movement.direction === 'out' ? '−' : '+'}
                    {Number(movement.quantityKg).toLocaleString(undefined, {
                      maximumFractionDigits: 1,
                    })}
                  </td>
                  <td>{movement.source}</td>
                  <td>{movement.detail}</td>
                  <td>{movement.reference || '—'}</td>
                </tr>
              ))}
              {stockMovements.length === 0 ? (
                <tr>
                  <td colSpan="8">No stock movements for the current filter.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      {silageLabelDialog ? (
        <div className="dialog-backdrop" role="presentation" onClick={() => setSilageLabelDialog(null)}>
          <div
            className="dialog-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="silage-label-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="silage-label-dialog-title">Print silage labels</h3>
            <p>
              Printing {silageLabelDialog.records.length} label(s) for{' '}
              <strong>{silageLabelDialog.seriesCode}</strong> (bags {silageLabelDialog.start} to{' '}
              {silageLabelDialog.end}).
            </p>
            <label className="form-grid">
              Bagging date (printed on each label)
              <input
                type="date"
                value={silageLabelDialog.baggingDate}
                onChange={(event) =>
                  setSilageLabelDialog((prev) => ({ ...prev, baggingDate: event.target.value }))
                }
              />
            </label>
            <div className="dialog-actions">
              <button type="button" onClick={() => setSilageLabelDialog(null)}>
                Cancel
              </button>
              <button type="button" onClick={confirmSilageLabelPrint}>
                Print labels
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {stockDeleteDialog ? (
        <div className="dialog-backdrop" role="presentation" onClick={() => setStockDeleteDialog(null)}>
          <div
            className="dialog-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-delete-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="stock-delete-dialog-title">Delete stock</h3>
            <p>
              <StockDeleteConfirmMessage plan={stockDeleteDialog} />
            </p>
            <p className="inline-hint">This cannot be undone.</p>
            <div className="dialog-actions">
              <button type="button" onClick={() => setStockDeleteDialog(null)}>
                Cancel
              </button>
              <button type="button" className="secondary-button" onClick={confirmStockDelete}>
                Delete stock
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {looseDeleteDialog ? (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={() => setLooseDeleteDialog(null)}
        >
          <div
            className="dialog-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="loose-stock-delete-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="loose-stock-delete-dialog-title">Delete loose fibre</h3>
            <p>
              Remove kilograms from <strong>{looseDeleteDialog.stockCode}</strong>. On hand:{' '}
              {Number(looseDeleteDialog.onHandKg).toLocaleString()} kg.
            </p>
            <div className="form-grid">
              <label>
                Date
                <input
                  type="date"
                  value={looseDeleteDialog.date}
                  onChange={(event) =>
                    setLooseDeleteDialog((prev) => ({ ...prev, date: event.target.value }))
                  }
                  required
                />
              </label>
              <label>
                Kilograms to delete
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  max={looseDeleteDialog.onHandKg}
                  value={looseDeleteDialog.quantityKg}
                  onChange={(event) =>
                    setLooseDeleteDialog((prev) => ({ ...prev, quantityKg: event.target.value }))
                  }
                  required
                />
              </label>
              <label className="full-width">
                Note
                <input
                  value={looseDeleteDialog.note}
                  onChange={(event) =>
                    setLooseDeleteDialog((prev) => ({ ...prev, note: event.target.value }))
                  }
                  placeholder="Optional reason"
                />
              </label>
            </div>
            <p className="inline-hint">
              This writes off loose fibre on hand. Prefer reversing the production record when that
              is what went wrong. Deletions appear in stock movements and can be restored from the
              deleted-stock list under Create stock.
            </p>
            <div className="dialog-actions">
              <button type="button" onClick={() => setLooseDeleteDialog(null)}>
                Cancel
              </button>
              <button type="button" className="secondary-button" onClick={confirmLooseStockDelete}>
                Delete stock
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function getHaulageTripWeightKg(trip) {
  if (typeof trip?.weighbridgeWeightKg === 'number' && trip.weighbridgeWeightKg > 0) {
    return trip.weighbridgeWeightKg
  }
  if (typeof trip?.officialWeightKg === 'number' && trip.officialWeightKg > 0) {
    return trip.officialWeightKg
  }
  return 0
}

function renumberHaulageTripsForDate(trips, date) {
  const sameDate = trips
    .filter((trip) => trip.date === date)
    .sort(
      (a, b) =>
        a.tripNumber - b.tripNumber || String(a.id ?? '').localeCompare(String(b.id ?? '')),
    )
  const orderMap = new Map(sameDate.map((trip, index) => [trip.id, index + 1]))
  return trips.map((trip) =>
    trip.date === date ? { ...trip, tripNumber: orderMap.get(trip.id) ?? trip.tripNumber } : trip,
  )
}

function HaulagePage({
  currentUser,
  currentUserDataEntryPermissions,
  employees,
  clockedInIds,
  haulageTrips,
  onCreateTrip,
  onUpdateTrip,
  mileageByDate,
  onSetMileageForDate,
  fuelEntries,
  onAddFuelEntry,
  maintenanceEntries,
  onAddMaintenanceEntry,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  selectedBatchFilter,
  onSelectedBatchFilterChange,
  availableBatches,
}) {
  const canCreateTrip = currentUserDataEntryPermissions.has('haulage-trip')
  const canManageMileage = currentUserDataEntryPermissions.has('haulage-mileage')
  const canViewHaulageRecords = canManageMileage || canCreateTrip
  const [showCreateTrip, setShowCreateTrip] = useState(false)
  const [showMileage, setShowMileage] = useState(false)
  const [showFuelEntry, setShowFuelEntry] = useState(false)
  const [showMaintenanceEntry, setShowMaintenanceEntry] = useState(false)
  const [showFuelHistory, setShowFuelHistory] = useState(false)
  const [showMaintenanceHistory, setShowMaintenanceHistory] = useState(false)
  const [showTripRecords, setShowTripRecords] = useState(false)
  const [tripDate, setTripDate] = useState(dateTo)
  const [tripBatch, setTripBatch] = useState(availableBatches[0] ?? '')
  const [weighbridgeWeightKg, setWeighbridgeWeightKg] = useState('')
  const [selectedDriverId, setSelectedDriverId] = useState('')
  const [selectedLoaderIds, setSelectedLoaderIds] = useState([])
  const [tripEntryStatus, setTripEntryStatus] = useState('')
  const [editingTripId, setEditingTripId] = useState('')
  const [editTripDate, setEditTripDate] = useState('')
  const [editTripBatch, setEditTripBatch] = useState('')
  const [editDriverId, setEditDriverId] = useState('')
  const [editWeighbridgeWeightKg, setEditWeighbridgeWeightKg] = useState('')
  const [editLoaderIds, setEditLoaderIds] = useState([])
  const [tripEditStatus, setTripEditStatus] = useState('')
  const [mileageDate, setMileageDate] = useState(dateTo)
  const [mileageKm, setMileageKm] = useState('')
  const [fuelDate, setFuelDate] = useState(dateTo)
  const [fuelLitres, setFuelLitres] = useState('')
  const [fuelCostKes, setFuelCostKes] = useState('')
  const [maintenanceDate, setMaintenanceDate] = useState(dateTo)
  const [maintenanceType, setMaintenanceType] = useState('service')
  const [maintenanceCostKes, setMaintenanceCostKes] = useState('')

  useEffect(() => {
    if (availableBatches.length === 0) {
      if (tripBatch) setTripBatch('')
      return
    }
    if (!availableBatches.includes(tripBatch)) {
      setTripBatch(availableBatches[0])
    }
  }, [availableBatches, tripBatch])

  const clockedInLoaders = employees
    .filter((employee) => employee.role === 'loader' && clockedInIds.includes(employee.id))
    .sort(compareEmployeesByName)
  const truckDrivers = useMemo(
    () =>
      employees
        .filter((employee) => employee.role === 'truck-driver')
        .sort(compareEmployeesByName),
    [employees],
  )
  const allLoaders = useMemo(
    () =>
      employees
        .filter((employee) => employee.role === 'loader')
        .sort(compareEmployeesByName),
    [employees],
  )

  useEffect(() => {
    if (selectedDriverId || truckDrivers.length === 0) {
      return
    }
    const clockedInDriver = truckDrivers.find((driver) => clockedInIds.includes(driver.id))
    setSelectedDriverId(clockedInDriver?.id ?? truckDrivers[0].id)
  }, [selectedDriverId, truckDrivers, clockedInIds])
  const filteredTrips =
    selectedBatchFilter === 'all'
      ? haulageTrips.filter((trip) => trip.date >= dateFrom && trip.date <= dateTo)
      : haulageTrips.filter(
          (trip) => normalizeBatchNumber(trip.batchNumber) === selectedBatchFilter,
        )
  const byDateCounts = filteredTrips.reduce((map, trip) => {
    map[trip.date] = (map[trip.date] ?? 0) + 1
    return map
  }, {})
  const tripsWithDistance = filteredTrips.map((trip) => ({
    ...trip,
    tripDistanceKm:
      mileageByDate[trip.date] && byDateCounts[trip.date]
        ? Number((mileageByDate[trip.date] / byDateCounts[trip.date]).toFixed(2))
        : (trip.tripDistanceKm ?? 0),
  }))
  const sortedTripsWithDistance = [...tripsWithDistance].sort((a, b) =>
    a.date === b.date ? b.tripNumber - a.tripNumber : b.date.localeCompare(a.date),
  )
  const visibleTripDates = new Set(tripsWithDistance.map((trip) => trip.date))
  const filteredFuelEntries =
    selectedBatchFilter === 'all'
      ? fuelEntries.filter((entry) => entry.date >= dateFrom && entry.date <= dateTo)
      : fuelEntries.filter((entry) => visibleTripDates.has(entry.date))
  const filteredMaintenanceEntries =
    selectedBatchFilter === 'all'
      ? maintenanceEntries.filter((entry) => entry.date >= dateFrom && entry.date <= dateTo)
      : maintenanceEntries.filter((entry) => visibleTripDates.has(entry.date))
  const sortedFuelEntries = [...filteredFuelEntries].sort((a, b) => b.date.localeCompare(a.date))
  const sortedMaintenanceEntries = [...filteredMaintenanceEntries].sort((a, b) =>
    b.date.localeCompare(a.date),
  )
  const totalTripWeight = sortedTripsWithDistance.reduce(
    (sum, trip) => sum + getHaulageTripWeightKg(trip),
    0,
  )
  const totalDistance = sortedTripsWithDistance.reduce((sum, trip) => sum + trip.tripDistanceKm, 0)
  const avgWeightPerTrip =
    sortedTripsWithDistance.length > 0 ? Math.round(totalTripWeight / sortedTripsWithDistance.length) : 0
  const avgLoadersPerTrip =
    sortedTripsWithDistance.length > 0
      ? Number(
          (
            sortedTripsWithDistance.reduce((sum, trip) => sum + trip.loaderIds.length, 0) /
            sortedTripsWithDistance.length
          ).toFixed(1),
        )
      : 0
  const totalFuelLitres = sortedFuelEntries.reduce((sum, entry) => sum + entry.litres, 0)
  const totalFuelCostKes = sortedFuelEntries.reduce((sum, entry) => sum + entry.costKes, 0)
  const totalMaintenanceCostKes = sortedMaintenanceEntries.reduce(
    (sum, entry) => sum + entry.costKes,
    0,
  )
  const kmPerLitre = totalFuelLitres > 0 ? Number((totalDistance / totalFuelLitres).toFixed(2)) : 0

  function handleLoaderToggle(loaderId) {
    setSelectedLoaderIds((prev) =>
      prev.includes(loaderId) ? prev.filter((id) => id !== loaderId) : [...prev, loaderId],
    )
  }

  function handleEditLoaderToggle(loaderId) {
    setEditLoaderIds((prev) =>
      prev.includes(loaderId) ? prev.filter((id) => id !== loaderId) : [...prev, loaderId],
    )
  }

  function startEditingTrip(trip) {
    setEditingTripId(trip.id)
    setEditTripDate(trip.date)
    setEditTripBatch(normalizeBatchNumber(trip.batchNumber))
    setEditDriverId(trip.driverId)
    setEditWeighbridgeWeightKg(String(getHaulageTripWeightKg(trip)))
    setEditLoaderIds([...(trip.loaderIds ?? [])])
    setTripEditStatus('')
  }

  function cancelEditingTrip() {
    setEditingTripId('')
    setTripEditStatus('')
  }

  function handleSaveTripEdit(event) {
    event.preventDefault()
    if (!canCreateTrip || !editingTripId) {
      return
    }
    const bridge = Number(editWeighbridgeWeightKg)
    const driver = employees.find((employee) => employee.id === editDriverId)
    if (!editTripDate || !editTripBatch || !editDriverId || !driver) {
      setTripEditStatus('Select a trip date, batch, and driver.')
      return
    }
    if (Number.isNaN(bridge) || bridge <= 0) {
      setTripEditStatus('Enter a valid weighbridge weight.')
      return
    }
    onUpdateTrip(editingTripId, {
      date: editTripDate,
      batchNumber: editTripBatch,
      weighbridgeWeightKg: bridge,
      driverId: editDriverId,
      loaderIds: editLoaderIds,
    })
    setTripEditStatus('Trip updated.')
    setEditingTripId('')
  }

  function handleCreateTrip(event) {
    event.preventDefault()
    const bridge = Number(weighbridgeWeightKg)
    const driver = employees.find((employee) => employee.id === selectedDriverId)
    if (!canCreateTrip) {
      return
    }
    if (!tripDate || !tripBatch || !selectedDriverId || !driver) {
      setTripEntryStatus('Select a trip date, batch, and driver.')
      return
    }
    if (!clockedInIds.includes(selectedDriverId)) {
      setTripEntryStatus('The selected driver must be clocked in at the scanner.')
      return
    }
    if (Number.isNaN(bridge) || bridge <= 0) {
      setTripEntryStatus('Enter a valid weighbridge weight.')
      return
    }
    onCreateTrip({
      date: tripDate,
      batchNumber: tripBatch,
      weighbridgeWeightKg: bridge,
      driverId: driver.id,
      driverName: driver.name,
      recordedById: currentUser?.id ?? '',
      recordedByName: currentUser?.name ?? '',
      loaderIds: selectedLoaderIds,
      loaderNames: selectedLoaderIds
        .map((id) => employees.find((employee) => employee.id === id)?.name)
        .filter(Boolean),
    })
    setWeighbridgeWeightKg('')
    setSelectedLoaderIds([])
    setTripEntryStatus('Trip saved.')
  }

  function handleMileageSubmit(event) {
    event.preventDefault()
    if (!canManageMileage) {
      return
    }
    const mileage = Number(mileageKm)
    if (!mileageDate || Number.isNaN(mileage) || mileage < 0) {
      return
    }
    onSetMileageForDate(mileageDate, mileage)
    setMileageKm('')
  }

  function handleFuelSubmit(event) {
    event.preventDefault()
    if (!canManageMileage) {
      return
    }
    const litres = Number(fuelLitres)
    const costKes = Number(fuelCostKes)
    if (!fuelDate || Number.isNaN(litres) || Number.isNaN(costKes) || litres <= 0 || costKes < 0) {
      return
    }
    onAddFuelEntry({ date: fuelDate, litres, costKes })
    setFuelLitres('')
    setFuelCostKes('')
  }

  function handleMaintenanceSubmit(event) {
    event.preventDefault()
    if (!canManageMileage) {
      return
    }
    const costKes = Number(maintenanceCostKes)
    if (!maintenanceDate || Number.isNaN(costKes) || costKes < 0) {
      return
    }
    onAddMaintenanceEntry({
      date: maintenanceDate,
      type: maintenanceType,
      costKes,
    })
    setMaintenanceCostKes('')
  }

  return (
    <section className="panel">
      <h2>Haulage</h2>
      <p>
        Record haulage trips using weighbridge weight, assign loaders, and track distance per day.
      </p>

      <h3>Trip Filters</h3>
      <div className="form-grid">
        <label>
          Batch Filter
          <select
            value={selectedBatchFilter}
            onChange={(event) => onSelectedBatchFilterChange(event.target.value)}
          >
            <option value="all">Date filtered trips</option>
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
          <h3>Total Trips</h3>
          <p>{tripsWithDistance.length}</p>
        </article>
        <article className="card">
          <h3>Total Leaf Mass</h3>
          <p>{totalTripWeight.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Average Mass per Trip</h3>
          <p>{avgWeightPerTrip.toLocaleString()} kg</p>
        </article>
        <article className="card">
          <h3>Total Distance</h3>
          <p>{totalDistance.toLocaleString()} km</p>
        </article>
        <article className="card">
          <h3>Average Loaders per Trip</h3>
          <p>{avgLoadersPerTrip}</p>
        </article>
        <article className="card">
          <h3>Total Fuel</h3>
          <p>{totalFuelLitres.toLocaleString()} L</p>
        </article>
        <article className="card">
          <h3>Fuel Efficiency</h3>
          <p>{kmPerLitre} km/L</p>
        </article>
        <article className="card">
          <h3>Total Fuel Cost</h3>
          <p>KES {totalFuelCostKes.toLocaleString()}</p>
        </article>
        <article className="card">
          <h3>Total Maintenance Cost</h3>
          <p>KES {totalMaintenanceCostKes.toLocaleString()}</p>
        </article>
      </div>

      <CollapsibleSection
        sectionId="create-trip"
        title="Create Trip"
        isOpen={showCreateTrip}
        onToggle={() => setShowCreateTrip((prev) => !prev)}
        canExpand={canCreateTrip}
        deniedMessage="You do not have haulage trip entry permission."
      >
        <form className="form-grid" onSubmit={handleCreateTrip}>
          <label>
            Trip Date
            <input type="date" value={tripDate} onChange={(event) => setTripDate(event.target.value)} />
          </label>
          <label>
            Batch
            <select value={tripBatch} onChange={(event) => setTripBatch(event.target.value)}>
              {availableBatches.map((batch) => (
                <option key={batch} value={batch}>
                  {batch}
                </option>
              ))}
            </select>
          </label>
          <label>
            Driver
            <select
              value={selectedDriverId}
              onChange={(event) => setSelectedDriverId(event.target.value)}
            >
              <option value="">Select driver</option>
              {truckDrivers.map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                  {clockedInIds.includes(driver.id) ? ' (clocked in)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            Weighbridge weight (kg)
            <input
              type="number"
              min="1"
              value={weighbridgeWeightKg}
              onChange={(event) => setWeighbridgeWeightKg(event.target.value)}
            />
          </label>
          <label>
            Clocked-in Loaders
            <div className="checklist">
              {clockedInLoaders.map((loader) => (
                <label key={loader.id} className="check-item">
                  <span>{loader.name}</span>
                  <input
                    type="checkbox"
                    checked={selectedLoaderIds.includes(loader.id)}
                    onChange={() => handleLoaderToggle(loader.id)}
                  />
                </label>
              ))}
            </div>
          </label>
          <button type="submit" disabled={!canCreateTrip}>
            Save Trip
          </button>
        </form>
        {!canCreateTrip && (
          <div className="placeholder">You need haulage trip entry permission to create trips.</div>
        )}
        {canCreateTrip && truckDrivers.length === 0 && (
          <div className="placeholder">No truck drivers are registered in the employee list.</div>
        )}
        {tripEntryStatus ? <p className="inline-hint">{tripEntryStatus}</p> : null}
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="mileage"
        title="Daily Mileage Allocation (Manager)"
        isOpen={showMileage}
        onToggle={() => setShowMileage((prev) => !prev)}
        canExpand={canManageMileage}
        deniedMessage="Only Admin or Harvesting Manager can open this section."
      >
        <form className="form-grid" onSubmit={handleMileageSubmit}>
          <label>
            Date
            <input
              type="date"
              value={mileageDate}
              onChange={(event) => setMileageDate(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <label>
            Total Daily Mileage (km)
            <input
              type="number"
              min="0"
              value={mileageKm}
              onChange={(event) => setMileageKm(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <button type="submit" disabled={!canManageMileage}>
            Save Mileage
          </button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="fuel"
        title="Fuel Entry (Manager)"
        isOpen={showFuelEntry}
        onToggle={() => setShowFuelEntry((prev) => !prev)}
        canExpand={canManageMileage}
        deniedMessage="Only Admin or Harvesting Manager can open this section."
      >
        <form className="form-grid" onSubmit={handleFuelSubmit}>
          <label>
            Date
            <input
              type="date"
              value={fuelDate}
              onChange={(event) => setFuelDate(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <label>
            Litres
            <input
              type="number"
              min="0"
              step="0.1"
              value={fuelLitres}
              onChange={(event) => setFuelLitres(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <label>
            Cost (KES)
            <input
              type="number"
              min="0"
              value={fuelCostKes}
              onChange={(event) => setFuelCostKes(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <button type="submit" disabled={!canManageMileage}>
            Save Fuel Entry
          </button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="maintenance"
        title="Maintenance / Repair Entry (Manager)"
        isOpen={showMaintenanceEntry}
        onToggle={() => setShowMaintenanceEntry((prev) => !prev)}
        canExpand={canManageMileage}
        deniedMessage="Only Admin or Harvesting Manager can open this section."
      >
        <form className="form-grid" onSubmit={handleMaintenanceSubmit}>
          <label>
            Date
            <input
              type="date"
              value={maintenanceDate}
              onChange={(event) => setMaintenanceDate(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <label>
            Type
            <select
              value={maintenanceType}
              onChange={(event) => setMaintenanceType(event.target.value)}
              disabled={!canManageMileage}
            >
              <option value="service">Service</option>
              <option value="repair">Repair</option>
            </select>
          </label>
          <label>
            Cost (KES)
            <input
              type="number"
              min="0"
              value={maintenanceCostKes}
              onChange={(event) => setMaintenanceCostKes(event.target.value)}
              disabled={!canManageMileage}
            />
          </label>
          <button type="submit" disabled={!canManageMileage}>
            Save Maintenance Entry
          </button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="fuel-history"
        title="Fuel History"
        isOpen={showFuelHistory}
        onToggle={() => setShowFuelHistory((prev) => !prev)}
        canExpand={canViewHaulageRecords}
        deniedMessage="You do not have haulage mileage permission."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Litres</th>
                <th>Cost (KES)</th>
              </tr>
            </thead>
            <tbody>
              {sortedFuelEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDisplayDate(entry.date)}</td>
                  <td>{entry.litres}</td>
                  <td>{entry.costKes.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="maintenance-history"
        title="Maintenance History"
        isOpen={showMaintenanceHistory}
        onToggle={() => setShowMaintenanceHistory((prev) => !prev)}
        canExpand={canViewHaulageRecords}
        deniedMessage="You do not have haulage mileage permission."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Cost (KES)</th>
              </tr>
            </thead>
            <tbody>
              {sortedMaintenanceEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDisplayDate(entry.date)}</td>
                  <td>{entry.type}</td>
                  <td>{entry.costKes.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        sectionId="trips"
        title="Trip Records"
        isOpen={showTripRecords}
        onToggle={() => setShowTripRecords((prev) => !prev)}
        canExpand={canViewHaulageRecords}
        deniedMessage="You do not have haulage mileage permission."
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Trip Number</th>
                <th>Batch</th>
                <th>Driver</th>
                <th>Number of Loaders</th>
                <th>Weighbridge weight (kg)</th>
                <th>Trip Distance (km)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
            {sortedTripsWithDistance.map((trip) => (
                <Fragment key={trip.id}>
                  <tr>
                    <td>{formatDisplayDate(trip.date)}</td>
                    <td>{trip.tripNumber}</td>
                    <td>{normalizeBatchNumber(trip.batchNumber)}</td>
                    <td>{trip.driverName}</td>
                    <td>{trip.loaderIds.length}</td>
                    <td>{getHaulageTripWeightKg(trip).toLocaleString()}</td>
                    <td>{trip.tripDistanceKm.toLocaleString()}</td>
                    <td>
                      {editingTripId === trip.id ? (
                        <span>Editing below</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditingTrip(trip)}
                          disabled={!canCreateTrip}
                        >
                          Edit trip
                        </button>
                      )}
                    </td>
                  </tr>
                  {editingTripId === trip.id && (
                    <tr>
                      <td colSpan="8">
                        <form className="form-grid record-edit-form" onSubmit={handleSaveTripEdit}>
                          <h4>Edit trip</h4>
                          <label>
                            Trip date
                            <input
                              type="date"
                              value={editTripDate}
                              onChange={(event) => setEditTripDate(event.target.value)}
                            />
                          </label>
                          <label>
                            Batch
                            <select
                              value={editTripBatch}
                              onChange={(event) => setEditTripBatch(event.target.value)}
                            >
                              {availableBatches.map((batch) => (
                                <option key={batch} value={batch}>
                                  {batch}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Driver
                            <select
                              value={editDriverId}
                              onChange={(event) => setEditDriverId(event.target.value)}
                            >
                              <option value="">Select driver</option>
                              {truckDrivers.map((driver) => (
                                <option key={driver.id} value={driver.id}>
                                  {driver.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Weighbridge weight (kg)
                            <input
                              type="number"
                              min="1"
                              value={editWeighbridgeWeightKg}
                              onChange={(event) => setEditWeighbridgeWeightKg(event.target.value)}
                            />
                          </label>
                          <label>
                            Loaders
                            <div className="checklist">
                              {allLoaders.map((loader) => (
                                <label key={loader.id} className="check-item">
                                  <span>{loader.name}</span>
                                  <input
                                    type="checkbox"
                                    checked={editLoaderIds.includes(loader.id)}
                                    onChange={() => handleEditLoaderToggle(loader.id)}
                                  />
                                </label>
                              ))}
                            </div>
                          </label>
                          <button type="submit">Save changes</button>
                          <button type="button" className="button-quiet" onClick={cancelEditingTrip}>
                            Cancel
                          </button>
                        </form>
                        {tripEditStatus ? <p className="inline-hint">{tripEditStatus}</p> : null}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  )
}

function HarvestingRecordPage({ employees, records }) {
  const { personId } = useParams()
  const [searchParams] = useSearchParams()
  const fromParam = searchParams.get('from')
  const toParam = searchParams.get('to')
  const selectedBatch = searchParams.get('batch') || 'all'
  const allDates = records.map((record) => record.harvestedOn).sort()
  const fallbackFrom = allDates[0]
  const fallbackTo = allDates[allDates.length - 1]
  const dateFrom = fromParam || fallbackFrom
  const dateTo = toParam || fallbackTo
  const periodDates = listDatesInRange(dateFrom, dateTo)
  const periodDatesDesc = [...periodDates].reverse()
  const selectedPerson = employees.find((employee) => employee.id === personId)

  if (!selectedPerson) {
    return (
      <section className="panel">
        <h2>Record not found</h2>
        <Link className="action-link" to="/activities/harvesting">
          Back to Harvesting Summary
        </Link>
      </section>
    )
  }

  const filteredRecords =
    selectedBatch === 'all'
      ? records.filter((record) => record.harvestedOn >= dateFrom && record.harvestedOn <= dateTo)
      : records.filter(
          (record) => normalizeBatchNumber(record.batchNumber) === selectedBatch,
        )

  if (selectedPerson.role === 'harvester') {
    const harvesterRecords = [...filteredRecords.filter((record) => record.harvesterId === personId)].sort(
      (a, b) => a.harvestedOn.localeCompare(b.harvestedOn),
    )
    const daysWorked = harvesterRecords.length
    const totalKg = harvesterRecords.reduce((sum, record) => sum + record.kg, 0)
    const averageKg = daysWorked > 0 ? Math.round(totalKg / daysWorked) : 0

    return (
      <section className="panel">
        <h2>{selectedPerson.name}</h2>
        <p className="harvesting-summary-period">
          Period: {formatDisplayDate(dateFrom)} – {formatDisplayDate(dateTo)}
          {selectedBatch !== 'all' ? ` | Batch ${selectedBatch}` : ''}
        </p>
        <Link className="action-link" to="/activities/harvesting">
          Back to Harvesting Summary
        </Link>
        <div className="table-wrap">
          <table className="harvesting-day-record-table">
            <thead>
              <tr>
                <th colSpan="2">Days worked in period</th>
              </tr>
              <tr>
                <th></th>
                <th>Leaves (kg)</th>
              </tr>
            </thead>
            <tbody>
              {harvesterRecords.length === 0 && (
                <tr>
                  <td colSpan="2">No harvest records for this period.</td>
                </tr>
              )}
              {harvesterRecords.map((record) => (
                <tr key={record.id}>
                  <td>{formatDisplayDate(record.harvestedOn)}</td>
                  <td>{record.kg.toLocaleString()}</td>
                </tr>
              ))}
              {harvesterRecords.length > 0 && (
                <tr className="harvesting-summary-averages">
                  <td></td>
                  <td>
                    <strong>{averageKg.toLocaleString()}</strong>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {daysWorked > 0 && (
          <p className="harvesting-day-record-footnote">
            Average of above ({daysWorked} day{daysWorked === 1 ? '' : 's'} worked)
          </p>
        )}
      </section>
    )
  }

  const supervisorDayMap = filteredRecords.reduce((map, record) => {
    if (record.recordedById !== personId) {
      return map
    }
    if (!map[record.harvestedOn]) {
      map[record.harvestedOn] = {
        harvestedOn: record.harvestedOn,
        recordsCaptured: 0,
        totalKg: 0,
        supervisorDailyWageKes: record.supervisorDailyWageKes ?? 0,
        batches: new Set(),
        clockInTime: record.clockInTime,
        clockOutTime: record.clockOutTime,
      }
    }
    map[record.harvestedOn].recordsCaptured += 1
    map[record.harvestedOn].totalKg += record.kg
    map[record.harvestedOn].batches.add(normalizeBatchNumber(record.batchNumber))
    return map
  }, {})
  const timeline = periodDatesDesc.map((date) => supervisorDayMap[date] || { harvestedOn: date, isAbsent: true })
  const daysWorked = timeline.filter((day) => !day.isAbsent).length

  return (
    <section className="panel">
      <h2>{selectedPerson.name}</h2>
      <p>
        Days worked: <strong>{daysWorked}</strong>
      </p>
      {selectedBatch !== 'all' && <p>Batch: {selectedBatch}</p>}
      <Link className="action-link" to="/activities/harvesting">
        Back to Harvesting Summary
      </Link>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Batch</th>
              <th>Records Captured</th>
              <th>Total KG Captured</th>
              <th>Daily Remuneration</th>
              <th>Clock in time</th>
              <th>Clock out time</th>
            </tr>
          </thead>
          <tbody>
            {timeline.map((day) => (
              <tr key={`${selectedPerson.id}-${day.harvestedOn}`}>
                <td>{formatDisplayDate(day.harvestedOn)}</td>
                <td>
                  {day.isAbsent
                    ? 'NA'
                    : Array.from(day.batches ?? []).sort().join(', ')}
                </td>
                <td>{day.isAbsent ? 'Absent' : day.recordsCaptured}</td>
                <td>{day.isAbsent ? 'Absent' : day.totalKg}</td>
                <td>
                  {day.isAbsent
                    ? 'NA'
                    : `KES ${(day.supervisorDailyWageKes ?? 0).toLocaleString()}`}
                </td>
                <td>{day.isAbsent ? 'NA' : day.clockInTime}</td>
                <td>{day.isAbsent ? 'NA' : day.clockOutTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function hydrateAppState(data, setters) {
  if (!data) {
    return
  }
  const sanitized = mergeOpeningStockRecords(sanitizePersistedAppState(data))
  const storedEmployees = Array.isArray(sanitized.employees) ? sanitized.employees : []
  const mergedEmployees = mergeEmployeesWithSeed(storedEmployees, mananasiStaffEmployees)
  const employeeIdMap = buildEmployeeIdMapFromNameMatch(storedEmployees, mergedEmployees)
  for (const [oldId, newId] of buildEmployeeIdMap(mergedEmployees)) {
    employeeIdMap.set(oldId, newId)
  }
  const remappedState =
    employeeIdMap.size > 0 ? remapEmployeeIdsInAppState(sanitized, employeeIdMap) : sanitized
  const remappedEmployees =
    employeeIdMap.size > 0
      ? remapEmployeeIdsInAppState({ employees: mergedEmployees }, employeeIdMap).employees
      : mergedEmployees
  const hydratedData = { ...remappedState, employees: remappedEmployees }

  if (Array.isArray(hydratedData.employees)) {
    setters.setEmployees(hydratedData.employees)
  }
  if (Array.isArray(hydratedData.customEmployeeRoles)) {
    setters.setCustomEmployeeRoles(hydratedData.customEmployeeRoles)
  }
  if (Array.isArray(hydratedData.signInAccounts)) {
    setters.setSignInAccounts(hydratedData.signInAccounts)
  }
  if (Array.isArray(hydratedData.customers)) setters.setCustomers(hydratedData.customers)
  if (typeof hydratedData.activeBatchNumber === 'string') {
    setters.setActiveBatchNumber(normalizeBatchNumber(hydratedData.activeBatchNumber))
  }
  if (Array.isArray(hydratedData.clockedInIds)) setters.setClockedInIds(hydratedData.clockedInIds)
  if (Array.isArray(hydratedData.records)) setters.setRecords(hydratedData.records)
  if (hydratedData.compensationRules) {
    setters.setCompensationRules({
      incentiveThresholdKg: hydratedData.compensationRules.incentiveThresholdKg ?? 250,
      incentiveRateKesPerKg: hydratedData.compensationRules.incentiveRateKesPerKg ?? 1,
      dailyWageRates: normalizeDailyWageRates(hydratedData.compensationRules.dailyWageRates),
    })
  }
  if (hydratedData.pagePermissionOverrides && typeof hydratedData.pagePermissionOverrides === 'object') {
    setters.setPagePermissionOverrides(hydratedData.pagePermissionOverrides)
    writePagePermissionOverrides(hydratedData.pagePermissionOverrides)
  }
  if (
    hydratedData.dataEntryPermissionOverrides &&
    typeof hydratedData.dataEntryPermissionOverrides === 'object'
  ) {
    setters.setDataEntryPermissionOverrides(hydratedData.dataEntryPermissionOverrides)
    writeDataEntryPermissionOverrides(hydratedData.dataEntryPermissionOverrides)
  }
  if (Array.isArray(hydratedData.haulageTrips)) setters.setHaulageTrips(hydratedData.haulageTrips)
  if (hydratedData.mileageByDate) setters.setMileageByDate(hydratedData.mileageByDate)
  if (Array.isArray(hydratedData.fuelEntries)) setters.setFuelEntries(hydratedData.fuelEntries)
  if (Array.isArray(hydratedData.maintenanceEntries)) {
    setters.setMaintenanceEntries(hydratedData.maintenanceEntries)
  }
  if (Array.isArray(hydratedData.decorticationAssignments)) {
    setters.setDecorticationAssignments(hydratedData.decorticationAssignments)
  }
  if (Array.isArray(hydratedData.decorticationRecords)) {
    setters.setDecorticationRecords(hydratedData.decorticationRecords)
  }
  if (Array.isArray(hydratedData.dryingRecords)) setters.setDryingRecords(hydratedData.dryingRecords)
  if (Array.isArray(hydratedData.dryingAssignments)) {
    setters.setDryingAssignments(hydratedData.dryingAssignments)
  }
  if (Array.isArray(hydratedData.brushingStockMovements)) {
    setters.setBrushingStockMovements(hydratedData.brushingStockMovements)
  }
  if (Array.isArray(hydratedData.brushingDailyRecords)) {
    setters.setBrushingDailyRecords(hydratedData.brushingDailyRecords)
  }
  if (Array.isArray(hydratedData.purificationRuns)) {
    setters.setPurificationRuns(hydratedData.purificationRuns)
  }
  if (Array.isArray(hydratedData.purificationReceipts)) {
    setters.setPurificationReceipts(hydratedData.purificationReceipts)
  }
  if (Array.isArray(hydratedData.cuttingRecords)) {
    setters.setCuttingRecords(hydratedData.cuttingRecords)
  }
  if (Array.isArray(hydratedData.stockCreations)) {
    setters.setStockCreations(hydratedData.stockCreations)
  }
  if (Array.isArray(hydratedData.stockDeletions)) {
    setters.setStockDeletions(hydratedData.stockDeletions)
  }
  if (Array.isArray(hydratedData.cardingShifts)) {
    setters.setCardingShifts(hydratedData.cardingShifts)
  }
  if (Array.isArray(hydratedData.balingRecords)) setters.setBalingRecords(hydratedData.balingRecords)
  if (Array.isArray(hydratedData.balingAssignments)) {
    setters.setBalingAssignments(hydratedData.balingAssignments)
  }
  if (Array.isArray(hydratedData.silageRecords)) setters.setSilageRecords(hydratedData.silageRecords)
  if (Array.isArray(hydratedData.invoiceDocuments)) {
    setters.setInvoiceDocuments(withRepairedInvoicePackingListLinks(hydratedData.invoiceDocuments))
  }
  if (Array.isArray(hydratedData.invoiceStockIssues)) {
    setters.setInvoiceStockIssues(hydratedData.invoiceStockIssues)
  }
  if (Array.isArray(hydratedData.suppliers)) {
    setters.setSuppliers(hydratedData.suppliers)
  }
  if (Array.isArray(hydratedData.purchaseOrders)) {
    setters.setPurchaseOrders(hydratedData.purchaseOrders.map(migratePurchaseOrder))
  }
  if (Array.isArray(hydratedData.purchaseOrderAuditLog)) {
    setters.setPurchaseOrderAuditLog(hydratedData.purchaseOrderAuditLog)
  }
  if (hydratedData.deletedEntityIds && typeof hydratedData.deletedEntityIds === 'object') {
    setters.setDeletedEntityIds(hydratedData.deletedEntityIds)
  }
  if (hydratedData.poApprovalLimits && typeof hydratedData.poApprovalLimits === 'object') {
    setters.setPoApprovalLimits(hydratedData.poApprovalLimits)
  }
  if (hydratedData.payrollAdjustments) setters.setPayrollAdjustments(hydratedData.payrollAdjustments)
  if (hydratedData.salaryPayrollAdjustments) {
    setters.setSalaryPayrollAdjustments(hydratedData.salaryPayrollAdjustments)
  }
  if (hydratedData.payrollApprovals) setters.setPayrollApprovals(hydratedData.payrollApprovals)
  if (Array.isArray(hydratedData.leaveRecords)) setters.setLeaveRecords(hydratedData.leaveRecords)
  if (Array.isArray(hydratedData.overUnderTimeRecords)) {
    setters.setOverUnderTimeRecords(hydratedData.overUnderTimeRecords)
  }
  if (Array.isArray(hydratedData.publicHolidays)) {
    setters.setPublicHolidays(hydratedData.publicHolidays)
  }
}

function App() {
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPath, setMenuPath] = useState(location.pathname)
  if (menuPath !== location.pathname) {
    setMenuPath(location.pathname)
    if (menuOpen) {
      setMenuOpen(false)
    }
  }
  const { ready, initialData, loadStatus, persist, syncError, syncing, lastSavedAt } =
    useBackendSync()
  useEffect(() => {
    if (!menuOpen) {
      return undefined
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])
  const hydratedRef = useRef(false)
  const [dataReady, setDataReady] = useState(false)
  const persistDelayRef = useRef(900)
  const { from: defaultDateFrom, to: defaultDateTo } = defaultDateFilterRange(7)
  const [employees, setEmployees] = useState(() => [...mananasiStaffEmployees])
  const [customEmployeeRoles, setCustomEmployeeRoles] = useState([])
  const [signInAccounts, setSignInAccounts] = useState([])
  const [customers, setCustomers] = useState([])
  const [activeBatchNumber, setActiveBatchNumber] = useState('')
  const [clockedInIds, setClockedInIds] = useState([])
  const [records, setRecords] = useState([])
  const [harvestingDateFrom, setHarvestingDateFrom] = useState(defaultDateFrom)
  const [harvestingDateTo, setHarvestingDateTo] = useState(defaultDateTo)
  const [harvestingBatchFilter, setHarvestingBatchFilter] = useState('all')
  const [haulageDateFrom, setHaulageDateFrom] = useState(defaultDateFrom)
  const [haulageDateTo, setHaulageDateTo] = useState(defaultDateTo)
  const [haulageBatchFilter, setHaulageBatchFilter] = useState('all')
  const [decorticationDateFrom, setDecorticationDateFrom] = useState(defaultDateFrom)
  const [decorticationDateTo, setDecorticationDateTo] = useState(defaultDateTo)
  const [decorticationBatchFilter, setDecorticationBatchFilter] = useState('all')
  const [dryingDateFrom, setDryingDateFrom] = useState(defaultDateFrom)
  const [dryingDateTo, setDryingDateTo] = useState(defaultDateTo)
  const [dryingBatchFilter, setDryingBatchFilter] = useState('all')
  const [brushingDateFrom, setBrushingDateFrom] = useState(defaultDateFrom)
  const [brushingDateTo, setBrushingDateTo] = useState(defaultDateTo)
  const [brushingBatchFilter, setBrushingBatchFilter] = useState('all')
  const [purificationDateFrom, setPurificationDateFrom] = useState(defaultDateFrom)
  const [purificationDateTo, setPurificationDateTo] = useState(defaultDateTo)
  const [purificationBatchFilter, setPurificationBatchFilter] = useState('all')
  const [cardingDateFrom, setCardingDateFrom] = useState(defaultDateFrom)
  const [cardingDateTo, setCardingDateTo] = useState(defaultDateTo)
  const [cardingBatchFilter, setCardingBatchFilter] = useState('all')
  const [balingDateFrom, setBalingDateFrom] = useState(defaultDateFrom)
  const [balingDateTo, setBalingDateTo] = useState(defaultDateTo)
  const [balingBatchFilter, setBalingBatchFilter] = useState('all')
  const [silageDateFrom, setSilageDateFrom] = useState(defaultDateFrom)
  const [silageDateTo, setSilageDateTo] = useState(defaultDateTo)
  const [silageBatchFilter, setSilageBatchFilter] = useState('all')
  const [stockDateFrom, setStockDateFrom] = useState(defaultDateFrom)
  const [stockDateTo, setStockDateTo] = useState(defaultDateTo)
  const [stockBatchFilter, setStockBatchFilter] = useState('absolute')
  const [compensationRules, setCompensationRules] = useState(defaultCompensationRules)
  const [authLeadershipId, setAuthLeadershipId] = useState(() =>
    readValidAuthLeadershipId(mananasiStaffEmployees),
  )
  const [pagePermissionOverrides, setPagePermissionOverrides] = useState(() => ({}))
  const [dataEntryPermissionOverrides, setDataEntryPermissionOverrides] = useState(() => ({}))
  const [attendanceRefreshing, setAttendanceRefreshing] = useState(false)
  const [payrollAdjustments, setPayrollAdjustments] = useState({})
  const [salaryPayrollAdjustments, setSalaryPayrollAdjustments] = useState({})
  const [payrollApprovals, setPayrollApprovals] = useState({})
  const [haulageTrips, setHaulageTrips] = useState([])
  const [mileageByDate, setMileageByDate] = useState({})
  const [fuelEntries, setFuelEntries] = useState([])
  const [maintenanceEntries, setMaintenanceEntries] = useState([])
  const [decorticationAssignments, setDecorticationAssignments] = useState([])
  const [decorticationRecords, setDecorticationRecords] = useState([])
  const [dryingAssignments, setDryingAssignments] = useState([])
  const [dryingRecords, setDryingRecords] = useState([])
  const [brushingStockMovements, setBrushingStockMovements] = useState([])
  const [brushingDailyRecords, setBrushingDailyRecords] = useState([])
  const [purificationRuns, setPurificationRuns] = useState([])
  const [purificationReceipts, setPurificationReceipts] = useState([])
  const [cuttingRecords, setCuttingRecords] = useState([])
  const [stockCreations, setStockCreations] = useState([])
  const [stockDeletions, setStockDeletions] = useState([])
  const [cardingShifts, setCardingShifts] = useState([])
  const [balingRecords, setBalingRecords] = useState([])
  const [balingAssignments, setBalingAssignments] = useState([])
  const [silageRecords, setSilageRecords] = useState([])
  const [invoiceDocuments, setInvoiceDocuments] = useState([])
  const [invoiceStockIssues, setInvoiceStockIssues] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [purchaseOrders, setPurchaseOrders] = useState([])
  const [purchaseOrderAuditLog, setPurchaseOrderAuditLog] = useState([])
  const [deletedEntityIds, setDeletedEntityIds] = useState({})
  const [poApprovalLimits, setPoApprovalLimits] = useState({})
  const [leaveRecords, setLeaveRecords] = useState([])
  const [overUnderTimeRecords, setOverUnderTimeRecords] = useState([])
  const [publicHolidays, setPublicHolidays] = useState([])

  const currentUser = employees.find((employee) => employee.id === authLeadershipId) ?? null

  useEffect(() => {
    if (!ready || hydratedRef.current || loadStatus === 'error') {
      return
    }
    hydrateAppState(initialData, {
      setEmployees,
      setCustomEmployeeRoles,
      setSignInAccounts,
      setCustomers,
      setActiveBatchNumber,
      setClockedInIds,
      setRecords,
      setCompensationRules,
      setPagePermissionOverrides,
      setDataEntryPermissionOverrides,
      setHaulageTrips,
      setMileageByDate,
      setFuelEntries,
      setMaintenanceEntries,
      setDecorticationAssignments,
      setDecorticationRecords,
      setDryingAssignments,
      setDryingRecords,
      setBrushingStockMovements,
      setBrushingDailyRecords,
      setPurificationRuns,
      setPurificationReceipts,
      setCuttingRecords,
      setStockCreations,
      setStockDeletions,
      setCardingShifts,
      setBalingRecords,
      setBalingAssignments,
      setSilageRecords,
      setInvoiceDocuments,
      setInvoiceStockIssues,
      setSuppliers,
      setPurchaseOrders,
      setPurchaseOrderAuditLog,
      setDeletedEntityIds,
      setPoApprovalLimits,
      setPayrollAdjustments,
      setSalaryPayrollAdjustments,
      setPayrollApprovals,
      setLeaveRecords,
      setOverUnderTimeRecords,
      setPublicHolidays,
    })
    hydratedRef.current = true
    setDataReady(true)
  }, [ready, initialData, loadStatus])

  useEffect(() => {
    if (!ready || !hydratedRef.current) {
      return
    }
    setInvoiceDocuments((prev) => withRepairedInvoicePackingListLinks(prev))
  }, [ready])

  const persistedSnapshot = useMemo(
    () =>
      sanitizePersistedAppState(
        mergeOpeningStockRecords({
        version: 1,
        employees,
        customEmployeeRoles,
        signInAccounts,
        customers,
        activeBatchNumber,
        records,
        compensationRules,
        pagePermissionOverrides,
        dataEntryPermissionOverrides,
        haulageTrips,
        mileageByDate,
        fuelEntries,
        maintenanceEntries,
        decorticationAssignments,
        decorticationRecords,
        dryingAssignments,
        dryingRecords,
        brushingStockMovements,
        brushingDailyRecords,
        purificationRuns,
        purificationReceipts,
        cuttingRecords,
        stockCreations,
        stockDeletions,
        cardingShifts,
        balingRecords,
        balingAssignments,
        silageRecords,
        invoiceDocuments,
        invoiceStockIssues,
        suppliers,
        purchaseOrders,
        purchaseOrderAuditLog,
        deletedEntityIds,
        poApprovalLimits,
        payrollAdjustments,
        salaryPayrollAdjustments,
        payrollApprovals,
        leaveRecords,
        overUnderTimeRecords,
        publicHolidays,
        }),
        { forPersist: true },
      ),
    [
      employees,
      customEmployeeRoles,
      signInAccounts,
      customers,
      activeBatchNumber,
      records,
      compensationRules,
      pagePermissionOverrides,
      dataEntryPermissionOverrides,
      haulageTrips,
      mileageByDate,
      fuelEntries,
      maintenanceEntries,
      decorticationAssignments,
      decorticationRecords,
      dryingAssignments,
      dryingRecords,
      brushingStockMovements,
      brushingDailyRecords,
      purificationRuns,
      purificationReceipts,
      cuttingRecords,
      stockCreations,
      stockDeletions,
      cardingShifts,
      balingRecords,
      balingAssignments,
      silageRecords,
      invoiceDocuments,
      invoiceStockIssues,
      suppliers,
      purchaseOrders,
      purchaseOrderAuditLog,
      deletedEntityIds,
      poApprovalLimits,
      payrollAdjustments,
      salaryPayrollAdjustments,
      payrollApprovals,
      leaveRecords,
      overUnderTimeRecords,
      publicHolidays,
    ],
  )

  useEffect(() => {
    if (!ready || !dataReady) {
      return
    }
    const delay = persistDelayRef.current
    persistDelayRef.current = 900
    persist(persistedSnapshot, { delay })
  }, [persistedSnapshot, ready, dataReady, persist])

  useEffect(() => {
    if (!ready) {
      return
    }
    fetchAppState()
      .then((state) => {
        if (Array.isArray(state?.clockedInIds)) {
          setClockedInIds(state.clockedInIds)
        }
      })
      .catch(() => {})
  }, [ready])

  const allowedPages = useMemo(
    () =>
      currentUser
        ? getEffectivePagePermissions(currentUser.id, pagePermissionOverrides, employees)
        : new Set(),
    [currentUser, pagePermissionOverrides, employees],
  )
  const readOnlyMode = !canMutateAppData(currentUser)
  const canEditFinalizedInvoices = canEditFinalizedInvoice(
    currentUser,
    dataEntryPermissionOverrides,
    employees,
  )
  const currentUserDataEntryPermissions = useMemo(
    () =>
      currentUser
        ? getEffectiveDataEntryPermissions(
            currentUser.id,
            dataEntryPermissionOverrides,
            employees,
          )
        : new Set(),
    [currentUser, dataEntryPermissionOverrides, employees],
  )

  const signInEmployees = useMemo(
    () =>
      employees
        .filter((employee) => employeeCanSignIn(employee, signInAccounts))
        .slice()
        .sort(compareEmployeesByName),
    [employees, signInAccounts],
  )

  function handleSignInAccountGranted(employeeId) {
    persistDelayRef.current = 0
    setSignInAccounts((prev) =>
      prev.some((item) => item.id === employeeId) ? prev : [...prev, { id: employeeId }],
    )
  }

  function handleSignInAccountRemoved(employeeId) {
    persistDelayRef.current = 0
    setSignInAccounts((prev) => prev.filter((item) => item.id !== employeeId))
    markEntitiesDeleted('signInAccounts', employeeId)
  }

  const availableBatchNumbers = useMemo(() => {
    const active = activeBatchNumber ? normalizeBatchNumber(activeBatchNumber) : ''
    const batches = new Set(
      [
        active,
        ...records.map((record) => normalizeBatchNumber(record.batchNumber)),
        ...haulageTrips.map((trip) => normalizeBatchNumber(trip.batchNumber)),
        ...decorticationRecords.map((record) => normalizeBatchNumber(record.batchNumber)),
        ...dryingRecords.map((record) => normalizeBatchNumber(record.batchNumber)),
        ...balingRecords.map((record) => normalizeBatchNumber(record.batchNumber)),
        ...silageRecords.map((record) => normalizeBatchNumber(record.batchNumber)),
        ...stockCreations.map((record) => normalizeBatchNumber(record.batchNumber)),
      ].filter(Boolean),
    )
    const sorted = Array.from(batches).sort()
    // Prefer the active harvesting batch first so new entry forms default to it.
    if (active && batches.has(active)) {
      return [active, ...sorted.filter((batch) => batch !== active)]
    }
    return sorted
  }, [
    activeBatchNumber,
    records,
    haulageTrips,
    decorticationRecords,
    dryingRecords,
    balingRecords,
    silageRecords,
    stockCreations,
  ])
  const availableLooseStockOptions = useMemo(() => {
    const stockMap = computeLooseStockMap({
      dryingRecords,
      brushingStockMovements,
      brushingDailyRecords,
      balingRecords,
      invoiceStockIssues,
      purificationRuns,
      cardingShifts,
      purificationReceipts,
      cuttingRecords,
      stockCreations,
      stockDeletions,
    })
    return Object.values(stockMap)
      .map((item) => ({ ...item, totalKg: Number(item.totalKg.toFixed(1)) }))
      .filter((item) => item.totalKg > 0)
      .sort((a, b) => b.totalKg - a.totalKg)
  }, [dryingRecords, brushingStockMovements, brushingDailyRecords, balingRecords, invoiceStockIssues, purificationRuns, purificationReceipts, cuttingRecords, stockCreations, stockDeletions, cardingShifts])
  const invoiceStockCatalog = useMemo(
    () =>
      computeAbsoluteStockCatalog({
        dryingRecords,
        brushingStockMovements,
        brushingDailyRecords,
        balingRecords,
        balingAssignments,
        silageRecords,
        invoiceStockIssues,
        purificationRuns,
        purificationReceipts,
        cuttingRecords,
        stockCreations,
        stockDeletions,
        cardingShifts,
      }),
    [
      dryingRecords,
      brushingStockMovements,
      brushingDailyRecords,
      balingRecords,
      silageRecords,
      invoiceStockIssues,
      purificationRuns,
      purificationReceipts,
      cuttingRecords,
      stockCreations,
      stockDeletions,
      cardingShifts,
    ],
  )
  function handleAddEmployee(input) {
    const permissions = currentUser
      ? getEffectiveDataEntryPermissions(
          currentUser.id,
          dataEntryPermissionOverrides,
          employees,
        )
      : new Set()
    if (!permissions.has('employee-add')) {
      return
    }
    const { role = 'harvester', ...profile } = input
    const nextWorkNo =
      role === 'director' ? nextDirectorWorkNumber(employees) : nextEmployeeWorkNumber(employees)
    if (!String(profile.name ?? '').trim()) {
      return
    }
    const employee = {
      id: nextWorkNo,
      role,
      roleHistory: [{ effectiveDate: toKenyaDateString(new Date()), role }],
      ...profile,
      position: profile.position || getEmployeeRoleLabel(role, customEmployeeRoles),
    }
    persistDelayRef.current = 0
    setEmployees((prev) => [...prev, employee])
    return { ok: true, employee }
  }

  function handleAddEmployeeRole(label) {
    const permissions = currentUser
      ? getEffectiveDataEntryPermissions(
          currentUser.id,
          dataEntryPermissionOverrides,
          employees,
        )
      : new Set()
    if (!permissions.has('employee-add')) {
      return { ok: false, message: 'You do not have permission to add a role.' }
    }
    const name = String(label ?? '').trim().replace(/\s+/g, ' ')
    if (name.length < 2) {
      return { ok: false, message: 'Enter the name of the new role.' }
    }
    const value = roleSlug(name)
    if (value.length < 2) {
      return { ok: false, message: 'Use letters or numbers in the role name.' }
    }
    const existing = listEmployeeRoleOptions(customEmployeeRoles).find(
      (option) => option.value === value || option.label.toLowerCase() === name.toLowerCase(),
    )
    if (existing) {
      return { ok: true, value: existing.value, message: `${existing.label} is already on the list.` }
    }
    setCustomEmployeeRoles((prev) => [...prev, { id: value, value, label: name }])
    return { ok: true, value, message: `${name} has been added to the role list.` }
  }

  function handleUpdateEmployeeRole(employeeId, role) {
    const employee = employees.find((item) => item.id === employeeId)
    if (!employee) {
      return { ok: false, message: 'Employee could not be found.' }
    }
    const permissions = currentUser
      ? getEffectiveDataEntryPermissions(
          currentUser.id,
          dataEntryPermissionOverrides,
          employees,
        )
      : new Set()
    if (!canEditEmployeeRoleForEmployee(permissions, employee)) {
      return { ok: false, message: 'You do not have permission to change this role.' }
    }
    if (employee.role === role) {
      return { ok: true, message: '' }
    }
    persistDelayRef.current = 0
    setEmployees((prev) =>
      prev.map((item) => {
        if (item.id !== employeeId) {
          return item
        }
        const oldRoleLabel = getEmployeeRoleLabel(item.role, customEmployeeRoles)
        const next = {
          ...item,
          role,
          roleHistory: appendEmployeeRoleHistory(item, role),
        }
        if (!item.position || item.position === oldRoleLabel) {
          next.position = getEmployeeRoleLabel(role, customEmployeeRoles)
        }
        return next
      }),
    )
    return { ok: true, message: `${employee.name} is now ${getEmployeeRoleLabel(role, customEmployeeRoles)}.` }
  }

  function handleUpdateDailyWageRate(rateKey, amountKes) {
    if (!DAILY_WAGE_RATE_KEYS.includes(rateKey)) {
      return
    }
    const permissions = currentUser
      ? getEffectiveDataEntryPermissions(
          currentUser.id,
          dataEntryPermissionOverrides,
          employees,
        )
      : new Set()
    if (!permissions.has('employee-wage-rates')) {
      return
    }
    const amount = Math.round(Number(amountKes))
    if (!Number.isFinite(amount) || amount <= 0) {
      return
    }
    setCompensationRules((prev) => ({
      ...prev,
      dailyWageRates: {
        ...normalizeDailyWageRates(prev.dailyWageRates),
        [rateKey]: amount,
      },
    }))
  }

  function handleUpdateEmployeeProfile(employeeId, profile) {
    if (!canMutateAppData(currentUser)) {
      return { ok: false, message: 'You cannot change employee details.' }
    }
    const permissions = getEffectiveDataEntryPermissions(
      currentUser.id,
      dataEntryPermissionOverrides,
      employees,
    )
    if (!permissions.has('employee-edit')) {
      return { ok: false, message: 'You do not have permission to edit employee details.' }
    }
    persistDelayRef.current = 0
    setEmployees((prev) =>
      prev.map((employee) => {
        if (employee.id !== employeeId) {
          return employee
        }
        const next = { ...employee, ...profile }
        if (profile.role && profile.role !== employee.role) {
          const oldRoleLabel = getEmployeeRoleLabel(employee.role, customEmployeeRoles)
          next.roleHistory = appendEmployeeRoleHistory(employee, profile.role)
          if (
            !profile.position ||
            profile.position === oldRoleLabel ||
            employee.position === oldRoleLabel
          ) {
            next.position = getEmployeeRoleLabel(profile.role, customEmployeeRoles)
          }
        }
        return next
      }),
    )
    return { ok: true, message: 'Employee details saved.' }
  }

  function handleLogout() {
    sessionStorage.removeItem(AUTH_SESSION_KEY)
    setAuthLeadershipId('')
  }

  function handleSaveEmployeePageAccess(employeeId, pageIds) {
    if (!canMutateAppData(currentUser)) {
      return
    }
    const unique = [...new Set(pageIds)].filter((id) => PAGE_ACCESS_IDS.includes(id))
    if (!unique.includes('dashboard')) {
      unique.unshift('dashboard')
    }
    setPagePermissionOverrides((prev) => {
      const next = { ...prev, [employeeId]: unique }
      writePagePermissionOverrides(next)
      return next
    })
  }

  function handleUpdatePayrollAdjustment(periodId, employeeId, adjustment, section = 'wages') {
    if (isPayrollSectionApproved(payrollApprovals, periodId, section)) {
      return
    }
    setPayrollAdjustments((prev) => ({
      ...prev,
      [periodId]: {
        ...(prev[periodId] ?? {}),
        [employeeId]: adjustment,
      },
    }))
  }

  function handleUpdateSalaryPayrollAdjustment(periodId, employeeId, adjustment, section = 'salaries') {
    if (isPayrollSectionApproved(payrollApprovals, periodId, section)) {
      return
    }
    setSalaryPayrollAdjustments((prev) => ({
      ...prev,
      [periodId]: {
        ...(prev[periodId] ?? {}),
        [employeeId]: adjustment,
      },
    }))
  }

  function handleApprovePayrollSection(periodId, section) {
    if (!currentUser || !canApprovePayroll(currentUser)) {
      return
    }
    setPayrollApprovals((prev) => ({
      ...prev,
      [periodId]: {
        ...(prev[periodId] ?? {}),
        [section]: createPayrollApproval(currentUser),
      },
    }))
  }

  function handleReleasePayrollSection(periodId, section) {
    if (!currentUser || !canApprovePayroll(currentUser)) {
      return
    }
    setPayrollApprovals((prev) => {
      const periodRecord = { ...(prev[periodId] ?? {}) }
      delete periodRecord[section]
      if (periodRecord.status === 'approved') {
        delete periodRecord.status
        delete periodRecord.approvedById
        delete periodRecord.approvedByName
        delete periodRecord.approvedAt
      }
      return {
        ...prev,
        [periodId]: periodRecord,
      }
    })
  }

  function handleClearEmployeePageAccessOverride(employeeId) {
    setPagePermissionOverrides((prev) => {
      const next = { ...prev }
      delete next[employeeId]
      writePagePermissionOverrides(next)
      return next
    })
  }

  function handleClearEmployeeDataEntryPermissionOverride(employeeId) {
    setDataEntryPermissionOverrides((prev) => {
      const next = { ...prev }
      delete next[employeeId]
      writeDataEntryPermissionOverrides(next)
      return next
    })
  }

  function handleSaveEmployeeDataEntryPermissions(employeeId, permissionIds) {
    if (!canMutateAppData(currentUser)) {
      return
    }
    const unique = [...new Set(permissionIds)].filter((id) => DATA_ENTRY_PERMISSION_IDS.includes(id))
    setDataEntryPermissionOverrides((prev) => {
      const next = { ...prev, [employeeId]: unique }
      writeDataEntryPermissionOverrides(next)
      return next
    })
  }

  function handleAddCustomer(input) {
    if (!canMutateAppData(currentUser)) {
      return
    }
    setCustomers((prev) => [
      ...prev,
      {
        id: nextCustomerId(prev),
        name: input.name,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2,
        city: input.city,
        postCode: input.postCode,
        country: input.country,
        email: input.email,
        phone: input.phone,
        companyRegistration: input.companyRegistration,
      },
    ])
  }

  function getSignInEmployeesById() {
    return new Map(signInEmployees.map((employee) => [employee.id, employee]))
  }

  function handleAddSupplier(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('procurement-entry')) {
      return
    }
    setSuppliers((prev) => [
      ...prev,
      {
        id: nextSupplierId(prev),
        name: input.name,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2,
        city: input.city,
        postCode: input.postCode,
        country: input.country,
        email: input.email,
        phone: input.phone,
        companyRegistration: input.companyRegistration,
      },
    ])
  }

  function handleUpdateSupplier(supplierId, input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('procurement-entry')) {
      return null
    }
    const existing = suppliers.find((item) => item.id === supplierId)
    if (!existing) {
      return null
    }
    let updated = null
    setSuppliers((prev) =>
      prev.map((supplier) => {
        if (supplier.id !== supplierId) {
          return supplier
        }
        updated = {
          ...supplier,
          name: input.name,
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2,
          city: input.city,
          postCode: input.postCode,
          country: input.country,
          email: input.email,
          phone: input.phone,
          companyRegistration: input.companyRegistration,
        }
        return updated
      }),
    )
    if (updated && input.name !== existing.name) {
      setPurchaseOrders((prev) =>
        prev.map((po) =>
          po.supplierId === supplierId ? { ...po, supplierName: input.name } : po,
        ),
      )
    }
    return updated
  }

  function handleCreatePurchaseOrder(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('procurement-entry')) {
      return null
    }
    const signInById = getSignInEmployeesById()
    const items = buildPoItemsFromInput(input.items, signInById)
    if (items.some((item) => !item.receiverEmployeeId)) {
      return null
    }
    let created = null
    setPurchaseOrders((prev) => {
      created = {
        id: `PO-${Date.now()}`,
        poNumber: nextPurchaseOrderNumber(prev),
        orderDate: input.orderDate,
        supplierId: input.supplierId,
        supplierName: input.supplierName,
        currency: 'KES',
        generalNotes: input.generalNotes ?? '',
        items,
        totalAmount: input.totalAmount,
        status: 'draft',
        authorizedById: '',
        authorizedByName: '',
        authorizedAt: null,
        createdById: currentUser.id,
        createdByName: currentUser.name,
        createdAt: new Date().toISOString(),
        finalizedAt: null,
      }
      return [created, ...prev]
    })
    return created
  }

  function handleUpdatePurchaseOrder(poId, input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('procurement-entry')) {
      return null
    }
    const existing = purchaseOrders.find((item) => item.id === poId)
    if (!existing || !isPurchaseOrderEditable(existing)) {
      return null
    }
    const signInById = getSignInEmployeesById()
    const items = buildPoItemsFromInput(input.items, signInById)
    if (items.some((item) => !item.receiverEmployeeId)) {
      return null
    }
    const wasAuthorized = existing.status === 'authorized'
    const itemsToSave = wasAuthorized
      ? items.map((item) => ({
          ...item,
          received: false,
          receivedAt: null,
          receivedById: '',
          receivedByName: '',
        }))
      : items
    let updated = null
    setPurchaseOrders((prev) =>
      prev.map((po) => {
        if (po.id !== poId) {
          return po
        }
        updated = {
          ...po,
          orderDate: input.orderDate,
          supplierId: input.supplierId,
          supplierName: input.supplierName,
          generalNotes: input.generalNotes ?? '',
          items: itemsToSave,
          totalAmount: input.totalAmount,
          ...(wasAuthorized
            ? {
                status: 'draft',
                authorizedById: '',
                authorizedByName: '',
                authorizedAt: null,
                finalizedAt: null,
              }
            : {}),
        }
        return updated
      }),
    )
    return updated ? { ...updated, requiresReapproval: wasAuthorized } : null
  }

  function handleAuthorizePurchaseOrder(poId, authorizerId) {
    const authorizer = employees.find((employee) => employee.id === authorizerId)
    if (!authorizer || !canMutateAppData(authorizer)) {
      return { ok: false, message: 'You cannot authorise purchase orders.' }
    }
    const po = purchaseOrders.find((item) => item.id === poId)
    if (!po) {
      return { ok: false, message: 'Purchase order not found.' }
    }
    if (po.status !== 'draft') {
      return { ok: false, message: 'Only draft purchase orders can be authorised.' }
    }
    if (!canEmployeeAuthorizePo(authorizer, po.totalAmount, poApprovalLimits)) {
      return {
        ok: false,
        message: `This purchase order total (KES ${po.totalAmount.toLocaleString(undefined, {
          minimumFractionDigits: 2,
        })}) exceeds your approval limit.`,
      }
    }
    setPurchaseOrders((prev) =>
      prev.map((item) =>
        item.id === poId
          ? {
              ...item,
              status: 'authorized',
              authorizedById: authorizer.id,
              authorizedByName: authorizer.name,
              authorizedAt: new Date().toISOString(),
            }
          : item,
      ),
    )
    return { ok: true, message: `${po.poNumber} authorised. You can now download the PDF.` }
  }

  function markEntitiesDeleted(collectionKey, ids) {
    const normalized = (Array.isArray(ids) ? ids : [ids])
      .filter((id) => id != null && id !== '')
      .map(String)
    if (normalized.length === 0) {
      return
    }
    setDeletedEntityIds((prev) => ({
      ...prev,
      [collectionKey]: Array.from(
        new Set([...(Array.isArray(prev[collectionKey]) ? prev[collectionKey] : []), ...normalized]),
      ),
    }))
  }

  function handleDeletePurchaseOrder(poId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('procurement-entry')) {
      return { ok: false, message: 'You do not have permission to delete purchase orders.' }
    }
    const po = purchaseOrders.find((item) => item.id === poId)
    if (!po) {
      return { ok: false, message: 'Purchase order not found.' }
    }
    if (!canDeletePurchaseOrder(po)) {
      return { ok: false, message: 'Only draft or authorised purchase orders can be deleted.' }
    }
    setPurchaseOrders((prev) => prev.filter((item) => item.id !== poId))
    markEntitiesDeleted('purchaseOrders', poId)
    setPurchaseOrderAuditLog((prev) => [
      buildPurchaseOrderDeletionAudit(po, currentUser),
      ...prev,
    ])
    return { ok: true, message: `${po.poNumber} deleted.` }
  }

  function handleMarkPoItemReceived(poId, itemId, receivedById) {
    const receiver = employees.find((employee) => employee.id === receivedById)
    if (!receiver || !canMutateAppData(receiver)) {
      return { ok: false, message: 'Could not record who received this item.' }
    }
    const po = purchaseOrders.find((item) => item.id === poId)
    if (!po || po.status !== 'authorized') {
      return { ok: false, message: 'Authorise the purchase order before marking items received.' }
    }
    const line = po.items.find((item) => item.id === itemId)
    if (!line) {
      return { ok: false, message: 'Line item not found.' }
    }
    if (line.received) {
      return { ok: false, message: 'This item has already been received.' }
    }
    if (!canEmployeeReceivePoItem(line, receivedById)) {
      return {
        ok: false,
        message: 'Only the employee assigned as receiver on this line can mark it as received.',
      }
    }
    let resultMessage = 'Item marked as received.'
    setPurchaseOrders((prev) =>
      prev.map((item) => {
        if (item.id !== poId) {
          return item
        }
        const items = item.items.map((line) => {
          if (line.id !== itemId || line.received) {
            return line
          }
          return {
            ...line,
            received: true,
            receivedAt: new Date().toISOString(),
            receivedById: receiver.id,
            receivedByName: receiver.name,
          }
        })
        const updated = { ...item, items }
        if (allItemsReceived(updated)) {
          resultMessage = `${item.poNumber} finalised — all items received.`
          return {
            ...updated,
            status: 'received',
            finalizedAt: new Date().toISOString(),
          }
        }
        return updated
      }),
    )
    return { ok: true, message: resultMessage }
  }

  function handleSetPoApprovalLimit(employeeId, maxAmountKes) {
    if (
      !canMutateAppData(currentUser) ||
      !currentUserDataEntryPermissions.has('procurement-approval-limits')
    ) {
      return
    }
    setPoApprovalLimits((prev) => {
      const next = { ...prev }
      if (maxAmountKes === null || maxAmountKes === undefined || maxAmountKes === '') {
        delete next[employeeId]
      } else {
        next[employeeId] = maxAmountKes
      }
      return next
    })
  }

  async function handleRefreshAttendance() {
    setAttendanceRefreshing(true)
    try {
      const state = await fetchAppState()
      if (Array.isArray(state?.clockedInIds)) {
        setClockedInIds(state.clockedInIds)
      }
    } finally {
      setAttendanceRefreshing(false)
    }
  }

  async function handleClockEmployee(employeeId, eventType) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('attendance-clock')) {
      return { ok: false, message: 'You do not have permission to clock employees in or out.' }
    }
    const employee = employees.find((item) => item.id === employeeId)
    if (!employee) {
      return { ok: false, message: 'Employee could not be found.' }
    }
    if (eventType !== 'clock_in' && eventType !== 'clock_out') {
      return { ok: false, message: 'Choose clock in or clock out.' }
    }
    try {
      const result = await postAttendanceEvent({
        employeeId,
        eventType,
        occurredAt: new Date().toISOString(),
        deviceId: 'manual',
        sourceEventId: `manual-${employeeId}-${eventType}-${Date.now()}`,
      })
      if (Array.isArray(result?.clockedInIds)) {
        setClockedInIds(result.clockedInIds)
      }
      const action = eventType === 'clock_in' ? 'clocked in' : 'clocked out'
      return { ok: true, message: `${employee.name} ${action}.` }
    } catch (error) {
      return { ok: false, message: error.message || 'Could not record the clock event.' }
    }
  }

  function handleAddLeaveRecord(input) {
    setLeaveRecords((prev) => [
      ...prev,
      buildLeaveRecord(
        {
          ...input,
          id: nextLeaveRecordId(prev),
          recordedById: currentUser?.id ?? null,
        },
        publicHolidays,
      ),
    ])
  }

  function handleRemoveLeaveRecord(recordId) {
    setLeaveRecords((prev) => prev.filter((record) => record.id !== recordId))
    markEntitiesDeleted('leaveRecords', recordId)
  }

  function handleAddOverUnderTimeRecord(input) {
    setOverUnderTimeRecords((prev) => [
      ...prev,
      buildOverUnderTimeRecord({
        ...input,
        id: nextOverUnderTimeRecordId(prev),
        recordedById: currentUser?.id ?? null,
      }),
    ])
  }

  function handleUpdateOverUnderTimeRecord(recordId, input) {
    setOverUnderTimeRecords((prev) =>
      prev.map((record) =>
        record.id === recordId
          ? buildOverUnderTimeRecord({
              ...record,
              ...input,
              id: record.id,
              recordedAt: record.recordedAt,
              recordedById: currentUser?.id ?? record.recordedById ?? null,
            })
          : record,
      ),
    )
  }

  function handleRemoveOverUnderTimeRecord(recordId) {
    setOverUnderTimeRecords((prev) => prev.filter((record) => record.id !== recordId))
    markEntitiesDeleted('overUnderTimeRecords', recordId)
  }

  function handleAddPublicHoliday(input) {
    setPublicHolidays((prev) => [
      ...prev,
      {
        id: nextPublicHolidayId(prev),
        date: input.date,
        name: input.name.trim(),
      },
    ])
  }

  function handleRemovePublicHoliday(holidayId) {
    setPublicHolidays((prev) => prev.filter((holiday) => holiday.id !== holidayId))
    markEntitiesDeleted('publicHolidays', holidayId)
  }

  function handleSubmitHarvestRecord(harvesterId, bundleWeights, recordedById) {
    const harvester = employees.find((employee) => employee.id === harvesterId)
    const recorder = employees.find((employee) => employee.id === recordedById)
    if (!harvester || !recorder) {
      return
    }
    if (
      recorder.role !== 'harvesting-supervisor' &&
      recorder.role !== 'harvesting-manager' &&
      recorder.role !== 'admin'
    ) {
      return
    }
    if (harvester.role !== 'harvester') {
      return
    }
    if (!clockedInIds.includes(harvester.id)) {
      return
    }
    const weights = Array.isArray(bundleWeights)
      ? bundleWeights.filter((weight) => typeof weight === 'number' && weight > 0)
      : []
    if (weights.length === 0) {
      return
    }
    const kg = Number(weights.reduce((sum, weight) => sum + weight, 0).toFixed(1))

    const harvestedOn = new Date().toISOString().slice(0, 10)
    const wage = calculateHarvestWage(kg, harvester, compensationRules, { workDate: harvestedOn })
    const supervisor = employees.find((employee) => employee.id === recordedById)
    const nextRecord = {
      id: `${harvesterId}-${Date.now()}`,
      harvesterId,
      harvesterName: harvester.name,
      bundleWeights: weights,
      kg,
      harvestedOn,
      clockInTime: '',
      clockOutTime: '',
      supervisorDailyWageKes: supervisor
        ? getEmployeeDailyWageKes(supervisor, {
            dailyWageRates: getDailyWageRatesFromCompensation(compensationRules),
          })
        : 0,
      batchNumber: normalizeBatchNumber(activeBatchNumber),
      ...wage,
      recordedById,
      recordedByName: recorder.name,
    }
    setRecords((prev) => [nextRecord, ...prev])
  }

  function handleCreateHaulageTrip(input) {
    const sameDateTrips = haulageTrips.filter((trip) => trip.date === input.date)
    const nextTrip = {
      id: `TRIP-${Date.now()}`,
      ...input,
      batchNumber: normalizeBatchNumber(input.batchNumber),
      tripNumber: sameDateTrips.length + 1,
      tripDistanceKm: 45,
    }
    setHaulageTrips((prev) => [nextTrip, ...prev])
  }

  function handleUpdateHaulageTrip(tripId, updates) {
    setHaulageTrips((prev) => {
      const existing = prev.find((trip) => trip.id === tripId)
      if (!existing) {
        return prev
      }

      const driver = employees.find((employee) => employee.id === updates.driverId)
      let next = prev.map((trip) => {
        if (trip.id !== tripId) {
          return trip
        }
        return {
          ...trip,
          date: updates.date,
          batchNumber: normalizeBatchNumber(updates.batchNumber),
          weighbridgeWeightKg: updates.weighbridgeWeightKg,
          driverId: updates.driverId,
          driverName: driver?.name ?? trip.driverName,
          loaderIds: updates.loaderIds,
          loaderNames: updates.loaderIds
            .map((id) => employees.find((employee) => employee.id === id)?.name)
            .filter(Boolean),
        }
      })

      if (existing.date !== updates.date) {
        next = renumberHaulageTripsForDate(next, existing.date)
        next = renumberHaulageTripsForDate(next, updates.date)
      }

      return next
    })
  }

  function handleSetMileageForDate(date, mileage) {
    setMileageByDate((prev) => ({
      ...prev,
      [date]: mileage,
    }))
  }

  function handleAddFuelEntry(input) {
    setFuelEntries((prev) => [
      { id: `FUEL-${Date.now()}`, ...input },
      ...prev,
    ])
  }

  function handleAddMaintenanceEntry(input) {
    setMaintenanceEntries((prev) => [
      { id: `MTN-${Date.now()}`, ...input },
      ...prev,
    ])
  }

  function handleCreateDecorticationProduction(input) {
    setDecorticationRecords((prev) => [
      { id: `DEC-${Date.now()}`, ...input },
      ...prev,
    ])
  }

  function handleUpdateDecorticationRecord(recordId, updates) {
    const record = decorticationRecords.find((item) => item.id === recordId)
    if (!record) {
      return { ok: false, message: 'Decortication record could not be found.' }
    }

    const normalizedBatchNumber = normalizeBatchNumber(updates.batchNumber ?? record.batchNumber)
    const nextFields = {
      date: updates.date ?? record.date,
      machine: updates.machine ?? record.machine,
      shiftNumber: updates.shiftNumber ?? record.shiftNumber,
      batchNumber: normalizedBatchNumber,
      supervisorId: updates.supervisorId ?? record.supervisorId,
      supervisorName: updates.supervisorName ?? record.supervisorName,
      operatorIds: updates.operatorIds ?? record.operatorIds,
      operatorNames: updates.operatorNames ?? record.operatorNames,
      leafInputKg: updates.leafInputKg ?? record.leafInputKg,
      waterM3: updates.waterM3 ?? record.waterM3,
      runtimeHours: updates.runtimeHours ?? record.runtimeHours,
    }

    const duplicate = findDuplicateDecorticationShift(decorticationRecords, nextFields, recordId)
    if (duplicate) {
      return {
        ok: false,
        message: formatDecorticationShiftConflictMessage(nextFields),
      }
    }

    const identityChanged =
      nextFields.date !== record.date ||
      nextFields.machine !== record.machine ||
      nextFields.shiftNumber !== record.shiftNumber ||
      nextFields.batchNumber !== normalizeBatchNumber(record.batchNumber)

    const linkedDryingRecord = dryingRecords.find((item) => item.decorticationRecordId === recordId)
    if (linkedDryingRecord && identityChanged) {
      const sourceStockCode = buildStockCode(record.batchNumber, record.machine, 'UBR')
      const hasBrushingActivity =
        brushingStockMovements.some(
          (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
        ) ||
        brushingDailyRecords.some(
          (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
        )
      if (hasBrushingActivity) {
        return {
          ok: false,
          message:
            'Cannot change date, machine, shift, or batch because drying output for this shift has already been used in brushing.',
        }
      }
    }

    setDecorticationRecords((prev) =>
      prev.map((item) => (item.id === recordId ? { ...item, ...nextFields } : item)),
    )

    if (record.assignmentId) {
      setDecorticationAssignments((prev) =>
        prev.map((item) =>
          item.id === record.assignmentId
            ? {
                ...item,
                date: nextFields.date,
                machine: nextFields.machine,
                shiftNumber: nextFields.shiftNumber,
                batchNumber: nextFields.batchNumber,
                supervisorId: nextFields.supervisorId,
                supervisorName: nextFields.supervisorName,
                operatorIds: nextFields.operatorIds,
                operatorNames: nextFields.operatorNames,
              }
            : item,
        ),
      )
    }

    if (linkedDryingRecord) {
      const dryingTimeDays = Math.max(
        0,
        Math.floor(
          (new Date(linkedDryingRecord.weighedDate).getTime() -
            new Date(nextFields.date).getTime()) /
            (1000 * 60 * 60 * 24),
        ),
      )
      setDryingRecords((prev) =>
        prev.map((item) =>
          item.id === linkedDryingRecord.id
            ? {
                ...item,
                decorticationDate: nextFields.date,
                machine: nextFields.machine,
                shiftNumber: nextFields.shiftNumber,
                batchNumber: nextFields.batchNumber,
                dryingTimeDays,
              }
            : item,
        ),
      )
    }

    return { ok: true, message: 'Shift details updated.' }
  }

  function handleAddDryingRecord(input) {
    if (dryingRecords.some((item) => item.decorticationRecordId === input.decorticationRecordId)) {
      return {
        ok: false,
        message: 'This decorticator shift already has drying output recorded.',
      }
    }
    setDryingRecords((prev) => {
      if (prev.some((item) => item.decorticationRecordId === input.decorticationRecordId)) {
        return prev
      }
      return [{ id: `DRY-${Date.now()}`, ...input }, ...prev]
    })
    return { ok: true, message: 'Drying output saved and synced to Decortication.' }
  }

  function handleUpdateDryingRecord(recordId, input) {
    const record = dryingRecords.find((item) => item.id === recordId)
    if (!record) {
      return { ok: false, message: 'Drying record could not be found.' }
    }
    const sourceStockCode = buildStockCode(record.batchNumber, record.machine, 'UBR')
    const hasBrushingActivity =
      brushingStockMovements.some(
        (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
      ) ||
      brushingDailyRecords.some(
        (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
      )
    if (hasBrushingActivity) {
      return {
        ok: false,
        message:
            'This drying record cannot be edited because unbrushed fibre from this batch has already been used in brushing.',
      }
    }
    const decorticationDate = input.decorticationDate ?? record.decorticationDate
    const dryingTimeDays = Math.max(
      0,
      Math.floor(
        (new Date(input.weighedDate).getTime() - new Date(decorticationDate).getTime()) /
          (1000 * 60 * 60 * 24),
      ),
    )
    setDryingRecords((prev) =>
      prev.map((item) =>
        item.id === recordId
          ? {
              ...item,
              weighedDate: input.weighedDate,
              decorticationDate,
              bundleWeights: input.bundleWeights,
              totalDriedKg: input.totalDriedKg,
              dryingTimeDays,
            }
          : item,
      ),
    )
    return { ok: true, message: 'Drying record updated and synced to Decortication.' }
  }

  function handleCancelDryingRecord(recordId) {
    const record = dryingRecords.find((item) => item.id === recordId)
    if (!record) {
      return { ok: false, message: 'Drying record could not be found.' }
    }
    const sourceStockCode = buildStockCode(record.batchNumber, record.machine, 'UBR')
    const hasBrushingActivity =
      brushingStockMovements.some(
        (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
      ) ||
      brushingDailyRecords.some(
        (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
      )
    if (hasBrushingActivity) {
      return {
        ok: false,
        message:
          'This drying record cannot be cancelled because unbrushed fibre from this batch has already been used in brushing.',
      }
    }
    setDryingRecords((prev) => prev.filter((item) => item.id !== recordId))
    markEntitiesDeleted('dryingRecords', recordId)
    return {
      ok: true,
      message: 'Drying record cancelled. The decorticator shift is available to record again.',
    }
  }

  function handleAddBrushingStockMovement(input) {
    const sourceStockCode = canonicalizeFibreStockCode(input.sourceStockCode)
    const quantityKg = Number(input.quantityKg) || 0
    if (!sourceStockCode || !(quantityKg > 0)) {
      return { ok: false, message: 'Enter the UBR stock and a quantity greater than zero.' }
    }
    if (input.type === 'issue') {
      const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
        { code: sourceStockCode, delta: -quantityKg },
      ])
      if (shortfall) {
        return { ok: false, message: shortfall }
      }
    }
    setBrushingStockMovements((prev) => [
      {
        id: `BRM-${Date.now()}`,
        ...input,
        sourceStockCode,
        quantityKg,
        batchNumber: normalizeBatchNumber(input.batchNumber),
      },
      ...prev,
    ])
    return { ok: true, message: 'Brushing stock movement saved.' }
  }

  function handleAddBrushingDailyRecord(input) {
    setBrushingDailyRecords((prev) => [
      {
        id: `BRD-${Date.now()}`,
        ...input,
        sourceStockCode: canonicalizeFibreStockCode(input.sourceStockCode),
        batchNumber: normalizeBatchNumber(input.batchNumber),
      },
      ...prev,
    ])
  }

  function namedFinishingTeam(supervisorId, memberIds) {
    const supervisor = supervisorId
      ? employees.find((employee) => employee.id === supervisorId)
      : null
    if (supervisorId && !supervisor) {
      return { error: 'Selected supervisor could not be found.' }
    }
    const members = []
    for (const id of memberIds ?? []) {
      const employee = employees.find((item) => item.id === id)
      if (employee && !members.some((item) => item.id === employee.id)) {
        members.push(employee)
      }
    }
    return {
      error: '',
      supervisorId: supervisor?.id ?? '',
      supervisorName: supervisor?.name ?? '',
      memberIds: members.map((employee) => employee.id),
      memberNames: members.map((employee) => employee.name),
    }
  }

  function handleSavePurificationRun(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('purification-entry')) {
      return { ok: false, message: 'You do not have permission to record purification runs.' }
    }
    const shiftNumber = parseShiftNumber(input.shiftNumber)
    if (!input.date || shiftNumber == null) {
      return { ok: false, message: 'Choose a date and shift 1, 2, or 3.' }
    }
    const existing = input.id ? purificationRuns.find((run) => run.id === input.id) : null
    if (input.id && !existing) {
      return { ok: false, message: 'Purification run could not be found.' }
    }
    const sameLegacyUbr =
      existing &&
      isUbrLooseStockCode(existing.sourceStockCode) &&
      canonicalizeFibreStockCode(input.sourceStockCode) ===
        canonicalizeFibreStockCode(existing.sourceStockCode)
    const production = normalizePurificationProduction({
      ...input,
      allowLegacyUbr: sameLegacyUbr,
      outputKg:
        input.outputKg === undefined || input.outputKg === null
          ? (existing?.outputKg ?? '')
          : input.outputKg,
      waterLitres:
        input.waterLitres === undefined || input.waterLitres === null
          ? (existing?.waterLitres ?? '')
          : input.waterLitres,
    })
    if (production.error) {
      return { ok: false, message: production.error }
    }
    const team = namedFinishingTeam(input.supervisorId, input.operatorIds)
    if (team.error) {
      return { ok: false, message: team.error }
    }
    const runNumber = existing
      ? Number(existing.runNumber)
      : nextPurificationRunNumber(purificationRuns, input.date, shiftNumber)
    const conflict = findPurificationRunConflict(
      purificationRuns,
      { date: input.date, shiftNumber, runNumber },
      existing?.id ?? '',
    )
    if (conflict) {
      return {
        ok: false,
        message: `Shift ${shiftNumber} run ${runNumber} on ${input.date} already exists.`,
      }
    }
    const nextRun = {
      ...(existing ?? {}),
      id: existing?.id ?? `PRUN-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      date: input.date,
      shiftNumber,
      runNumber,
      supervisorId: team.supervisorId,
      supervisorName: team.supervisorName,
      operatorIds: team.memberIds,
      operatorNames: team.memberNames,
      ...production.value,
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      ...purificationStockDeltas(existing, -1),
      ...purificationStockDeltas(nextRun, 1),
    ])
    if (shortfall) {
      return { ok: false, message: shortfall }
    }
    persistDelayRef.current = 0
    setPurificationRuns((prev) =>
      existing
        ? prev.map((run) => (run.id === existing.id ? nextRun : run))
        : [nextRun, ...prev],
    )
    const outputNote =
      !existing && !(Number(nextRun.outputKg) > 0)
        ? ' Dried output can be recorded once the fibre has been weighed.'
        : ''
    return {
      ok: true,
      message: existing
        ? `Shift ${shiftNumber} run ${runNumber} updated.`
        : `Shift ${shiftNumber} run ${runNumber} saved.${outputNote}`,
    }
  }

  function handleRecordPurificationOutput(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('purification-entry')) {
      return { ok: false, message: 'You do not have permission to record purification output.' }
    }
    const existing = purificationRuns.find((run) => run.id === input?.runId)
    if (!existing) {
      return { ok: false, message: 'Select the reactor run this dried fibre came from.' }
    }
    if (!input?.weighedDate) {
      return { ok: false, message: 'Choose the date the dried fibre was weighed.' }
    }
    const production = normalizePurificationProduction({
      sourceStockCode: existing.sourceStockCode,
      inputKg: existing.inputKg,
      outputKg: input.outputKg,
      waterLitres: existing.waterLitres,
      allowLegacyUbr: isUbrLooseStockCode(existing.sourceStockCode),
    })
    if (production.error) {
      return { ok: false, message: production.error }
    }
    if (!(production.value.outputKg > 0)) {
      return { ok: false, message: 'Enter the dried purified fibre weight.' }
    }
    const nextRun = {
      ...existing,
      ...production.value,
      outputWeighedDate: input.weighedDate,
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      ...purificationStockDeltas(existing, -1),
      ...purificationStockDeltas(nextRun, 1),
    ])
    if (shortfall) {
      return { ok: false, message: shortfall }
    }
    persistDelayRef.current = 0
    setPurificationRuns((prev) => prev.map((run) => (run.id === existing.id ? nextRun : run)))
    return {
      ok: true,
      message: `Recorded ${nextRun.outputKg} kg of dried fibre for shift ${existing.shiftNumber} run ${existing.runNumber} as ${nextRun.outputStockCode}.`,
    }
  }

  function handleClearPurificationOutput(runId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('purification-entry')) {
      return { ok: false, message: 'You do not have permission to change purification output.' }
    }
    const existing = purificationRuns.find((run) => run.id === runId)
    if (!existing) {
      return { ok: false, message: 'Purification run could not be found.' }
    }
    if (!(Number(existing.outputKg) > 0)) {
      return { ok: false, message: 'This run does not have a dried output yet.' }
    }
    const nextRun = {
      ...existing,
      outputKg: 0,
      efficiency: null,
      outputWeighedDate: '',
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      ...purificationStockDeltas(existing, -1),
      ...purificationStockDeltas(nextRun, 1),
    ])
    if (shortfall) {
      return {
        ok: false,
        message: 'This dried output cannot be cleared because the purified fibre has already been used.',
      }
    }
    setPurificationRuns((prev) => prev.map((run) => (run.id === existing.id ? nextRun : run)))
    return {
      ok: true,
      message: `Cleared the dried output for shift ${existing.shiftNumber} run ${existing.runNumber}. The run can be weighed again.`,
    }
  }

  function handleDeletePurificationRun(runId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('purification-entry')) {
      return { ok: false, message: 'You do not have permission to delete purification runs.' }
    }
    const existing = purificationRuns.find((run) => run.id === runId)
    if (!existing) {
      return { ok: false, message: 'Purification run could not be found.' }
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      ...purificationStockDeltas(existing, -1),
    ])
    if (shortfall) {
      return {
        ok: false,
        message: 'This run cannot be deleted because its purified fibre has already been used.',
      }
    }
    setPurificationRuns((prev) => prev.filter((run) => run.id !== runId))
    markEntitiesDeleted('purificationRuns', runId)
    return {
      ok: true,
      message: `Shift ${existing.shiftNumber} run ${existing.runNumber} deleted.`,
    }
  }

  function handleSavePurificationReceipt(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('purification-entry')) {
      return { ok: false, message: 'You do not have permission to receive purification stock.' }
    }
    const option = (invoiceStockCatalog ?? []).find(
      (item) => item.stockCode === input.sourceStockCode && item.stockForm === input.stockForm,
    )
    const normalized = normalizePurificationReceipt(input, option)
    if (normalized.error) {
      return { ok: false, message: normalized.error }
    }
    let brokenBaleIds = []
    if (normalized.value.sourceStockForm === 'Baled') {
      const plan = selectBalesToBreak(
        balingRecords,
        normalized.value.sourceStockCode,
        normalized.value.baleCount,
      )
      if (plan.error) {
        return { ok: false, message: plan.error }
      }
      brokenBaleIds = plan.baleIds
      normalized.value.quantityKg = plan.quantityKg
    }
    if (!(Number(normalized.value.quantityKg) > 0)) {
      return {
        ok: false,
        message: 'The fibre received has no weight, so it was not added to PPUR stock.',
      }
    }
    if (normalized.value.sourceStockForm !== 'Baled') {
      const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
        { code: normalized.value.sourceStockCode, delta: -normalized.value.quantityKg },
      ])
      if (shortfall) {
        return { ok: false, message: shortfall }
      }
    }
    const receipt = {
      id: `PREC-${Date.now()}`,
      ...normalized.value,
      brokenBaleIds,
      receivedById: currentUser?.id ?? '',
      receivedByName: currentUser?.name ?? '',
    }
    if (brokenBaleIds.length > 0) {
      const broken = new Set(brokenBaleIds)
      setBalingRecords((prev) =>
        prev.map((record) =>
          broken.has(record.id) ? { ...record, purificationReceiptId: receipt.id } : record,
        ),
      )
    }
    setPurificationReceipts((prev) => [receipt, ...prev])
    const brokenNote =
      brokenBaleIds.length > 0
        ? ` ${brokenBaleIds.length} bale${brokenBaleIds.length === 1 ? '' : 's'} broken.`
        : ''
    return {
      ok: true,
      message: `Received ${receipt.quantityKg} kg into ${receipt.outputStockCode}. It is now loose PPUR stock.${brokenNote}`,
    }
  }

  function handleDeletePurificationReceipt(receiptId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('purification-entry')) {
      return { ok: false, message: 'You do not have permission to remove received stock.' }
    }
    const existing = purificationReceipts.find((receipt) => receipt.id === receiptId)
    if (!existing) {
      return { ok: false, message: 'Received stock record could not be found.' }
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      { code: existing.outputStockCode, delta: -Number(existing.quantityKg) },
    ])
    if (shortfall) {
      return {
        ok: false,
        message: 'This receipt cannot be removed because that fibre has already gone into a reactor run.',
      }
    }
    const broken = new Set(existing.brokenBaleIds ?? [])
    if (broken.size > 0) {
      setBalingRecords((prev) =>
        prev.map((record) =>
          broken.has(record.id) && record.purificationReceiptId === existing.id
            ? { ...record, purificationReceiptId: '' }
            : record,
        ),
      )
    }
    setPurificationReceipts((prev) => prev.filter((receipt) => receipt.id !== receiptId))
    markEntitiesDeleted('purificationReceipts', receiptId)
    return { ok: true, message: `Removed ${existing.quantityKg} kg from ${existing.outputStockCode}.` }
  }

  function handleCreateStock(input) {
    if (!canCreateStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to create stock.' }
    }
    const normalized = normalizeStockCreation(input)
    if (normalized.error) {
      return { ok: false, message: normalized.error }
    }
    const id = `STK-${Date.now()}`
    const value = normalized.value
    const creation = {
      id,
      ...value,
      createdById: currentUser?.id ?? '',
      createdByName: currentUser?.name ?? '',
    }
    if (value.stockForm === 'Baled') {
      const records = buildCreatedBalingRecords(creation, balingRecords)
      setBalingRecords((prev) => [...records, ...prev])
    }
    if (value.stockForm === 'Silage') {
      const records = buildCreatedSilageRecords(creation, silageRecords)
      setSilageRecords((prev) => [...records, ...prev])
    }
    if (value.stockForm === 'Carded') {
      creation.bales = value.bales.map((bale, index) => ({
        id: `${id}-CBL-${index + 1}`,
        weightKg: bale.weightKg,
        baleCode: bale.baleCode,
      }))
    }
    setStockCreations((prev) => [creation, ...prev])
    if (creation.stockForm === 'Loose') {
      const beforeKg = looseOnHandKg(availableLooseStockOptions, creation.stockCode)
      const effect = describeLooseStockCreateEffect(
        creation.stockCode,
        beforeKg,
        creation.quantityKg,
      )
      return {
        ok: true,
        message: `Created ${creation.quantityKg} kg as ${creation.stockCode}. ${effect}`,
        stockCode: creation.stockCode,
        beforeKg,
        afterKg: projectLooseOnHandAfterCreate(beforeKg, creation.quantityKg),
      }
    }
    return {
      ok: true,
      message: `Created ${creation.quantityKg} kg as ${creation.stockCode}.`,
      stockCode: creation.stockCode,
    }
  }

  function handleDeleteStockCreation(creationId) {
    if (!canCreateStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to remove created stock.' }
    }
    const existing = stockCreations.find((item) => item.id === creationId)
    if (!existing) {
      return { ok: false, message: 'Created stock could not be found.' }
    }
    if (existing.stockForm === 'Loose') {
      const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
        { code: existing.stockCode, delta: -Number(existing.quantityKg) },
      ])
      if (shortfall) {
        return { ok: false, message: 'This stock cannot be removed because it has already been used.' }
      }
    }
    if (existing.stockForm === 'Baled') {
      const created = balingRecords.filter((record) => record.stockCreationId === existing.id)
      const held = created.filter((record) => isBaleHeldInStock(record))
      if (created.length !== existing.baleCount || held.length !== existing.baleCount) {
        return {
          ok: false,
          message: 'This stock cannot be removed because some of these bales have already been used.',
        }
      }
      setBalingRecords((prev) => prev.filter((record) => record.stockCreationId !== existing.id))
      markEntitiesDeleted(
        'balingRecords',
        created.map((record) => record.id),
      )
    }
    if (existing.stockForm === 'Silage') {
      const created = silageRecords.filter((record) => record.stockCreationId === existing.id)
      if (created.length !== existing.baleCount) {
        return {
          ok: false,
          message: 'This stock cannot be removed because some of these bags have already been used.',
        }
      }
      setSilageRecords((prev) => prev.filter((record) => record.stockCreationId !== existing.id))
      markEntitiesDeleted(
        'silageRecords',
        created.map((record) => record.id),
      )
    }
    if (existing.stockForm === 'Carded') {
      const saleShortfall = describeCardedSaleShortfall(
        cardingShifts,
        invoiceStockIssues,
        stockCreations.filter((item) => item.id !== existing.id),
      )
      if (saleShortfall) {
        return {
          ok: false,
          message: 'This stock cannot be removed because some of these bales have already been sold.',
        }
      }
    }
    setStockCreations((prev) => prev.filter((item) => item.id !== existing.id))
    markEntitiesDeleted('stockCreations', existing.id)
    return { ok: true, message: `Removed ${existing.quantityKg} kg of ${existing.stockCode}.` }
  }

  function handleSaveCuttingRecord(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('carding-entry')) {
      return { ok: false, message: 'You do not have permission to record cutting.' }
    }
    const normalized = normalizeCuttingRecord(input)
    if (normalized.error) {
      return { ok: false, message: normalized.error }
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      { code: normalized.value.sourceStockCode, delta: -normalized.value.quantityKg },
    ])
    if (shortfall) {
      return { ok: false, message: shortfall }
    }
    const record = {
      id: `CUT-${Date.now()}`,
      date: toKenyaDateString(new Date()),
      ...normalized.value,
    }
    setCuttingRecords((prev) => [record, ...prev])
    return {
      ok: true,
      message: `Cut ${record.quantityKg} kg of ${record.sourceStockCode} into ${record.outputStockCode}.`,
    }
  }

  function handleDeleteCuttingRecord(recordId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('carding-entry')) {
      return { ok: false, message: 'You do not have permission to remove a cutting record.' }
    }
    const existing = cuttingRecords.find((record) => record.id === recordId)
    if (!existing) {
      return { ok: false, message: 'Cutting record could not be found.' }
    }
    const shortfall = describeStockShortfall(
      balancesByStockCode(availableLooseStockOptions),
      cuttingStockDeltas(existing, -1),
    )
    if (shortfall) {
      return {
        ok: false,
        message: 'This cut cannot be removed because that fibre has already gone into carding.',
      }
    }
    setCuttingRecords((prev) => prev.filter((record) => record.id !== recordId))
    markEntitiesDeleted('cuttingRecords', recordId)
    return { ok: true, message: `Removed ${existing.quantityKg} kg from ${existing.outputStockCode}.` }
  }

  function handleSaveCardingShift(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('carding-entry')) {
      return { ok: false, message: 'You do not have permission to record carding shifts.', shiftId: '' }
    }
    const identity = normalizeCardingShiftIdentity(input)
    if (identity.error) {
      return { ok: false, message: identity.error, shiftId: '' }
    }
    const team = namedFinishingTeam(input.supervisorId, input.attendantIds)
    if (team.error) {
      return { ok: false, message: team.error, shiftId: '' }
    }
    const existing = input.id ? cardingShifts.find((shift) => shift.id === input.id) : null
    if (input.id && !existing) {
      return { ok: false, message: 'Carding shift could not be found.', shiftId: '' }
    }
    const conflict = findCardingShiftConflict(cardingShifts, identity.value, existing?.id ?? '')
    if (conflict) {
      return {
        ok: false,
        message: `A carding shift ${identity.value.shiftNumber} on ${identity.value.date} already exists.`,
        shiftId: '',
      }
    }
    const hasOutput = (existing?.lines ?? []).some((line) => Number(line.outputKg) > 0)
    const stockChanged = existing?.sourceStockCode
      ? existing.sourceStockCode !== identity.value.sourceStockCode
      : Number(existing?.fibreLength) !== identity.value.fibreLength
    if (existing && hasOutput && stockChanged) {
      return {
        ok: false,
        message: 'Cut fibre stock is fixed once carded output has been recorded for this shift.',
        shiftId: existing.id,
      }
    }
    const nextShift = {
      ...(existing ?? { lines: [] }),
      id: existing?.id ?? `CSH-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      date: identity.value.date,
      shiftNumber: identity.value.shiftNumber,
      fibreLength: identity.value.fibreLength,
      sourceStockCode: identity.value.sourceStockCode,
      supervisorId: team.supervisorId,
      supervisorName: team.supervisorName,
      attendantIds: team.memberIds,
      attendantNames: team.memberNames,
      lines: existing?.lines ?? [],
    }
    persistDelayRef.current = 0
    setCardingShifts((prev) =>
      existing
        ? prev.map((shift) => (shift.id === existing.id ? nextShift : shift))
        : [nextShift, ...prev],
    )
    return {
      ok: true,
      shiftId: nextShift.id,
      message: existing
        ? `Shift ${nextShift.shiftNumber} on ${nextShift.date} updated.`
        : `Shift ${nextShift.shiftNumber} started. Record the output for this shift next.`,
    }
  }

  function handleDeleteCardingShift(shiftId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('carding-entry')) {
      return { ok: false, message: 'You do not have permission to delete carding shifts.' }
    }
    const existing = cardingShifts.find((shift) => shift.id === shiftId)
    if (!existing) {
      return { ok: false, message: 'Carding shift could not be found.' }
    }
    const deltas = (existing.lines ?? []).flatMap((line) =>
      cardingLineStockDeltas(line, existing.fibreLength, -1),
    )
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), deltas)
    if (shortfall) {
      return {
        ok: false,
        message: 'This shift cannot be deleted because its carded fibre has already been used.',
      }
    }
    const saleShortfall = describeCardedSaleShortfall(
      cardingShifts.filter((shift) => shift.id !== shiftId),
      invoiceStockIssues,
      stockCreations,
    )
    if (saleShortfall) {
      return {
        ok: false,
        message: 'This shift cannot be deleted because some of its carded bales have already been sold.',
      }
    }
    setCardingShifts((prev) => prev.filter((shift) => shift.id !== shiftId))
    markEntitiesDeleted('cardingShifts', shiftId)
    return {
      ok: true,
      message: `Shift ${existing.shiftNumber} on ${existing.date} deleted.`,
    }
  }

  function handleSaveCardingLine(input) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('carding-entry')) {
      return { ok: false, message: 'You do not have permission to record carding output.' }
    }
    const shift = cardingShifts.find((item) => item.id === input.shiftId)
    if (!shift) {
      return { ok: false, message: 'Start a carding shift before recording output.' }
    }
    const production = normalizeCardingLine(input, shift.fibreLength)
    if (production.error) {
      return { ok: false, message: production.error }
    }
    const runtimeHours = Number(input.runtimeHours)
    if (!Number.isFinite(runtimeHours) || runtimeHours <= 0 || runtimeHours > 24) {
      return {
        ok: false,
        message: 'Enter the shift runtime in hours, up to 24.',
      }
    }
    const runtime = Number(runtimeHours.toFixed(1))
    const existingLine = input.lineId
      ? (shift.lines ?? []).find((line) => line.id === input.lineId)
      : null
    if (input.lineId && !existingLine) {
      return { ok: false, message: 'Carding output record could not be found.' }
    }
    const nextLine = {
      ...(existingLine ?? {}),
      id: existingLine?.id ?? `CLN-${Date.now()}`,
      ...production.value,
      bales: production.value.bales.map((bale, index) => ({
        id: existingLine?.bales?.[index]?.id ?? `CBL-${Date.now()}-${index + 1}`,
        weightKg: bale.weightKg,
        baleCode: bale.baleCode,
      })),
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      ...cardingLineStockDeltas(existingLine, shift.fibreLength, -1),
      ...cardingLineStockDeltas(nextLine, shift.fibreLength, 1),
    ])
    if (shortfall) {
      return { ok: false, message: shortfall }
    }
    const nextShifts = cardingShifts.map((item) => {
      if (item.id !== shift.id) {
        return item
      }
      const lines = existingLine
        ? (item.lines ?? []).map((line) => (line.id === existingLine.id ? nextLine : line))
        : [nextLine, ...(item.lines ?? [])]
      return { ...item, lines, runtimeHours: runtime }
    })
    const saleShortfall = describeCardedSaleShortfall(nextShifts, invoiceStockIssues, stockCreations)
    if (saleShortfall) {
      return { ok: false, message: saleShortfall }
    }
    persistDelayRef.current = 0
    setCardingShifts((prev) =>
      prev.map((item) => {
        if (item.id !== shift.id) {
          return item
        }
        const lines = existingLine
          ? (item.lines ?? []).map((line) => (line.id === existingLine.id ? nextLine : line))
          : [nextLine, ...(item.lines ?? [])]
        return { ...item, lines, runtimeHours: runtime }
      }),
    )
    const baleList = nextLine.bales.map((bale) => bale.baleCode).join(', ')
    return {
      ok: true,
      bales: nextLine.bales,
      message: existingLine
        ? `Carding output updated. ${nextLine.bales.length} bale${nextLine.bales.length === 1 ? '' : 's'} (${baleList}), listed as ${nextLine.outputStockCode}.`
        : `Carding output saved. ${nextLine.bales.length} bale${nextLine.bales.length === 1 ? '' : 's'} (${baleList}), listed as ${nextLine.outputStockCode}.`,
    }
  }

  function handlePrintCardingLabels(bales) {
    const records = (bales ?? [])
      .filter((bale) => bale?.baleCode)
      .map((bale) => ({ baleCode: bale.baleCode, baleWeightKg: bale.weightKg }))
    const count = printBaleLabelsPdf(records, `carding-bale-labels-${Date.now()}.pdf`, {
      showWeight: true,
    })
    return count > 0
      ? { ok: true, message: `Opened ${count} carding bale label${count === 1 ? '' : 's'}.` }
      : { ok: false, message: 'There are no carding bale labels to print.' }
  }

  function handleDeleteCardingLine(shiftId, lineId) {
    if (!canMutateAppData(currentUser) || !currentUserDataEntryPermissions.has('carding-entry')) {
      return { ok: false, message: 'You do not have permission to delete carding output.' }
    }
    const shift = cardingShifts.find((item) => item.id === shiftId)
    const existingLine = shift?.lines?.find((line) => line.id === lineId)
    if (!shift || !existingLine) {
      return { ok: false, message: 'Carding output record could not be found.' }
    }
    const shortfall = describeStockShortfall(balancesByStockCode(availableLooseStockOptions), [
      ...cardingLineStockDeltas(existingLine, shift.fibreLength, -1),
    ])
    if (shortfall) {
      return {
        ok: false,
        message: 'This output cannot be deleted because the carded fibre has already been used.',
      }
    }
    const nextShifts = cardingShifts.map((item) =>
      item.id === shift.id
        ? { ...item, lines: (item.lines ?? []).filter((line) => line.id !== lineId) }
        : item,
    )
    const saleShortfall = describeCardedSaleShortfall(nextShifts, invoiceStockIssues, stockCreations)
    if (saleShortfall) {
      return {
        ok: false,
        message: 'This output cannot be deleted because some of these carded bales have already been sold.',
      }
    }
    setCardingShifts((prev) =>
      prev.map((item) =>
        item.id === shift.id
          ? { ...item, lines: (item.lines ?? []).filter((line) => line.id !== lineId) }
          : item,
      ),
    )
    return { ok: true, message: 'Carding output removed and stock reversed.' }
  }

  function handleCreateBales(inputRecords) {
    setBalingRecords((prev) => [
      ...inputRecords.map((item, index) => ({ id: `BAL-${Date.now()}-${index + 1}`, ...item })),
      ...prev,
    ])
  }

  function handleCreateSilageStock(inputRecords) {
    setSilageRecords((prev) => [
      ...inputRecords.map((item, index) => ({ id: `SLG-${Date.now()}-${index + 1}`, ...item })),
      ...prev,
    ])
  }

  function applyStockLineDeletePlan(plan) {
    const removeIds = new Set(plan.recordIds)
    if (plan.collectionKey === 'silageRecords') {
      setSilageRecords((prev) => prev.filter((record) => !removeIds.has(String(record.id))))
    } else {
      setBalingRecords((prev) => prev.filter((record) => !removeIds.has(String(record.id))))
    }
    markEntitiesDeleted(plan.collectionKey, plan.recordIds)
    if (plan.stockCreationIds.length > 0) {
      const creationIds = new Set(plan.stockCreationIds.map(String))
      setStockCreations((prev) => prev.filter((item) => !creationIds.has(String(item.id))))
      markEntitiesDeleted('stockCreations', plan.stockCreationIds)
    }
    return {
      ok: true,
      message: `Deleted ${plan.count} ${plan.unit}${plan.count === 1 ? '' : 's'} (${plan.totalKg} kg) from ${plan.stockCode}.`,
    }
  }

  function handleApplyStockLineDelete(plan) {
    if (!canDeleteStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to delete stock.' }
    }
    if (!plan?.ok) {
      return plan ?? { ok: false, message: 'Nothing to delete.' }
    }
    return applyStockLineDeletePlan(plan)
  }

  function handleDeleteLooseStock(input) {
    if (!canDeleteStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to delete stock.' }
    }
    const stockCode = String(input?.stockCode ?? '').trim()
    const onHandKg = looseOnHandKg(availableLooseStockOptions, stockCode)
    const normalized = normalizeLooseStockDeletion(input, { onHandKg })
    if (normalized.error) {
      return { ok: false, message: normalized.error }
    }
    const deletion = {
      id: `STKDEL-${Date.now()}`,
      ...normalized.value,
      deletedById: currentUser?.id ?? '',
      deletedByName: currentUser?.name ?? '',
    }
    persistDelayRef.current = 0
    setStockDeletions((prev) => [deletion, ...prev])
    return {
      ok: true,
      message: `Deleted ${deletion.quantityKg} kg of ${deletion.stockCode}.`,
      deletion,
    }
  }

  function handleUndoStockDeletion(deletionId) {
    if (!canDeleteStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to restore deleted stock.' }
    }
    const existing = stockDeletions.find((item) => item.id === deletionId)
    if (!existing) {
      return { ok: false, message: 'Deleted stock record could not be found.' }
    }
    setStockDeletions((prev) => prev.filter((item) => item.id !== existing.id))
    markEntitiesDeleted('stockDeletions', existing.id)
    return {
      ok: true,
      message: `Restored ${existing.quantityKg} kg of ${existing.stockCode}.`,
    }
  }

  function handleDeleteBaledStock(baleSeriesCode, start, end) {
    if (!canDeleteStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to delete stock.' }
    }
    const plan = planStockLineDelete({
      stockForm: 'Baled',
      stockCode: baleSeriesCode,
      silageRecords,
      balingRecords,
      start,
      end,
    })
    if (!plan.ok) {
      return plan
    }
    return applyStockLineDeletePlan(plan)
  }

  function handleDeleteSilageStock(seriesCode, start, end) {
    if (!canDeleteStock(currentUser, dataEntryPermissionOverrides, employees)) {
      return { ok: false, message: 'You do not have permission to delete stock.' }
    }
    const plan = planStockLineDelete({
      stockForm: 'Silage',
      stockCode: seriesCode,
      silageRecords,
      balingRecords,
      start,
      end,
    })
    if (!plan.ok) {
      return plan
    }
    return applyStockLineDeletePlan(plan)
  }

  function handleCreateInvoiceDocument(input) {
    if (!canMutateAppData(currentUser)) {
      return null
    }
    const isProforma = input.documentType === 'proforma'
    const isSample = input.documentType === 'sample'
    const prefix = isProforma ? 'PFI' : isSample ? 'SMP' : 'INV'
    const nextSequence = nextCommercialSequence(invoiceDocuments, input.documentType)
    const documentNumber = isProforma || isSample ? `${prefix}-${nextSequence}` : String(nextSequence)
    const nextDocument = {
      id: `${prefix}-${Date.now()}`,
      ...input,
      documentNumber,
      totalAmount: Number(input.items.reduce((sum, item) => sum + item.amount, 0).toFixed(2)),
      status: 'draft',
      createdAt: new Date().toISOString(),
      sourceProformaId: null,
      finalizedAt: null,
    }
    setInvoiceDocuments((prev) => [nextDocument, ...prev])
    return nextDocument
  }

  function handleDeleteInvoiceDocument(documentId) {
    if (!canMutateAppData(currentUser)) {
      return { ok: false, message: 'You have read-only access and cannot delete invoices.' }
    }
    const document = invoiceDocuments.find((item) => item.id === documentId)
    if (!document || !canDeleteUnfinalizedDocument(document, invoiceDocuments)) {
      return {
        ok: false,
        message: 'Only a draft that has not been finalised can be deleted.',
      }
    }
    const sourceProformaId = document.sourceProformaId
    persistDelayRef.current = 0
    setInvoiceDocuments((prev) =>
      prev
        .filter((item) => item.id !== documentId)
        .map((item) => {
          if (
            sourceProformaId &&
            item.id === sourceProformaId &&
            item.convertedInvoiceId === documentId
          ) {
            return {
              ...item,
              status: 'draft',
              convertedInvoiceId: null,
              convertedAt: null,
            }
          }
          return item
        }),
    )
    markEntitiesDeleted('invoiceDocuments', documentId)
    const label = commercialDocumentLabel(document.documentType)
    return {
      ok: true,
      message: `${label} ${document.documentNumber} deleted. That number can be used again.`,
    }
  }

  function handleUpdateInvoiceDocument(documentId, input) {
    if (!canMutateAppData(currentUser)) {
      return null
    }
    const canEditFinalized = canEditFinalizedInvoice(
      currentUser,
      dataEntryPermissionOverrides,
      employees,
    )
    const existingDocument = invoiceDocuments.find((item) => item.id === documentId)
    if (
      !existingDocument ||
      !canEditInvoiceDocument(existingDocument, { canEditFinalized }) ||
      existingDocument.documentType === 'packing-list'
    ) {
      return null
    }

    const wasFinalized = isFinalizedStockDocument(existingDocument)

    if (wasFinalized) {
      const restoreResult = restoreInvoiceFinalizeStock({
        document: existingDocument,
        balingRecords,
        silageRecords,
        invoiceStockIssues,
      })
      if (!restoreResult.ok) {
        return null
      }
      setBalingRecords(restoreResult.balingRecords)
      setSilageRecords(restoreResult.silageRecords)
      setInvoiceStockIssues(restoreResult.invoiceStockIssues)
    }

    let updatedDocument = null
    setInvoiceDocuments((prev) =>
      prev.map((document) => {
        if (document.id !== documentId) {
          return document
        }
        updatedDocument = {
          ...document,
          ...input,
          documentType: document.documentType,
          documentNumber: document.documentNumber,
          createdAt: document.createdAt,
          sourceProformaId: document.sourceProformaId,
          totalAmount: Number(input.items.reduce((sum, item) => sum + item.amount, 0).toFixed(2)),
          status: wasFinalized ? 'draft' : document.status,
          finalizedAt: wasFinalized ? null : document.finalizedAt,
          finalizedStockSnapshot: wasFinalized ? null : document.finalizedStockSnapshot,
        }
        return updatedDocument
      }),
    )
    return updatedDocument
  }

  function handleFinalizeInvoiceDocument(documentId) {
    if (!canMutateAppData(currentUser)) {
      return { ok: false, message: 'You have read-only access and cannot finalize invoices.' }
    }
    const document = invoiceDocuments.find((item) => item.id === documentId)
    if (!document) {
      return { ok: false, message: 'Document could not be found.' }
    }
    if (document.documentType !== 'invoice' && document.documentType !== 'sample') {
      return {
        ok: false,
        message: 'Only invoices and samples can be finalized. Convert proforma invoices to an invoice first.',
      }
    }
    if (!canFinalizeInvoiceDocument(document)) {
      return { ok: false, message: 'Only draft invoices can be finalized.' }
    }
    const stockCatalog = computeAbsoluteStockCatalog({
      dryingRecords,
      brushingStockMovements,
      brushingDailyRecords,
      balingRecords,
      silageRecords,
      invoiceStockIssues,
      purificationRuns,
      purificationReceipts,
      cuttingRecords,
      stockCreations,
      stockDeletions,
      cardingShifts,
    })
    const stockValidationErrors = validateInvoiceStockLines(document.items, stockCatalog)
    if (stockValidationErrors.length > 0) {
      return { ok: false, message: stockValidationErrors[0] }
    }
    const stockResult = applyInvoiceFinalizeStockReduction({
      document,
      balingRecords,
      silageRecords,
      invoiceStockIssues,
    })
    if (!stockResult.ok) {
      return { ok: false, message: stockResult.message }
    }
    setBalingRecords(stockResult.balingRecords)
    setSilageRecords(stockResult.silageRecords)
    setInvoiceStockIssues(stockResult.invoiceStockIssues)
    setInvoiceDocuments((prev) =>
      prev.map((item) =>
        item.id === documentId
          ? {
              ...item,
              status: 'finalized',
              finalizedAt: new Date().toISOString(),
              finalizedStockSnapshot: stockResult.stockSnapshot,
            }
          : item,
      ),
    )
    return {
      ok: true,
      message: `${commercialDocumentLabel(document.documentType)} ${document.documentNumber} finalized. Stock has been reduced.`,
    }
  }

  function handleConvertProformaToInvoice(documentId) {
    if (!canMutateAppData(currentUser)) {
      return { ok: false, message: 'You have read-only access and cannot convert proformas.' }
    }
    const source = invoiceDocuments.find((item) => item.id === documentId)
    if (!source || source.documentType !== 'proforma') {
      return { ok: false, message: 'Only proforma invoices can be converted.' }
    }
    if (source.status === 'converted') {
      return { ok: false, message: 'This proforma has already been converted to an invoice.' }
    }
    const nextSequence = nextCommercialSequence(invoiceDocuments, 'invoice')
    const converted = {
      ...source,
      id: `INV-${Date.now()}`,
      documentType: 'invoice',
      documentNumber: String(nextSequence),
      status: 'draft',
      createdAt: new Date().toISOString(),
      sourceProformaId: source.id,
      finalizedAt: null,
    }
    setInvoiceDocuments((prev) => [
      converted,
      ...prev.map((item) =>
        item.id === documentId
          ? {
              ...item,
              status: 'converted',
              convertedInvoiceId: converted.id,
              convertedAt: new Date().toISOString(),
            }
          : item,
      ),
    ])
    return {
      ok: true,
      message: `Invoice ${converted.documentNumber} created from proforma ${source.documentNumber}. Review and finalize it when ready.`,
      document: converted,
    }
  }

  function handleConvertInvoiceToPackingList(documentId) {
    if (!canMutateAppData(currentUser)) {
      return { ok: false, message: 'You have read-only access and cannot create packing lists.' }
    }
    const source = invoiceDocuments.find((item) => item.id === documentId)
    if (!source || source.documentType !== 'invoice') {
      return { ok: false, message: 'Only invoices can be converted to packing lists.' }
    }
    const existingPackingList = findPackingListForInvoice(source, invoiceDocuments)
    if (existingPackingList) {
      if (!source.convertedPackingListId) {
        setInvoiceDocuments((prev) =>
          withRepairedInvoicePackingListLinks(prev).map((item) =>
            item.id === documentId
              ? {
                  ...item,
                  convertedPackingListId: existingPackingList.id,
                  convertedAt: item.convertedAt ?? existingPackingList.createdAt ?? null,
                }
              : item,
          ),
        )
      }
      return {
        ok: false,
        message: `Packing list ${existingPackingList.documentNumber} already exists for invoice ${source.documentNumber}.`,
      }
    }
    if (!canConvertInvoiceToPackingList(source, invoiceDocuments)) {
      return {
        ok: false,
        message: 'Only finalized invoices without an existing packing list can be converted.',
      }
    }
    const draft = buildPackingListFromInvoice(source, balingRecords, silageRecords)
    const duplicateNumber = invoiceDocuments.some(
      (document) =>
        document.documentType === 'packing-list' &&
        String(document.documentNumber) === String(source.documentNumber),
    )
    if (duplicateNumber) {
      return {
        ok: false,
        message: `Packing list ${source.documentNumber} already exists.`,
      }
    }
    const converted = {
      id: `PL-${Date.now()}`,
      ...draft,
      status: 'draft',
      createdAt: new Date().toISOString(),
      finalizedAt: null,
      totals: computePackingListTotals(draft.items),
    }
    setInvoiceDocuments((prev) => [
      converted,
      ...prev.map((item) =>
        item.id === documentId
          ? {
              ...item,
              convertedPackingListId: converted.id,
              convertedAt: new Date().toISOString(),
            }
          : item,
      ),
    ])
    return {
      ok: true,
      message: `Packing list ${converted.documentNumber} created from invoice ${source.documentNumber}. Enter bale counts, CBM, and gross weights, then finalize.`,
      document: converted,
    }
  }

  function handleUpdatePackingList(documentId, input) {
    if (!canMutateAppData(currentUser)) {
      return null
    }
    let updatedDocument = null
    setInvoiceDocuments((prev) =>
      prev.map((document) => {
        if (document.id !== documentId) {
          return document
        }
        if (!canEditPackingList(document)) {
          return document
        }
        updatedDocument = {
          ...document,
          ...input,
          documentType: 'packing-list',
          documentNumber: document.documentNumber,
          status: document.status,
          createdAt: document.createdAt,
          sourceInvoiceId: document.sourceInvoiceId,
          customerId: document.customerId,
          customerName: document.customerName,
          customerAddress: document.customerAddress,
          customerRegistration: document.customerRegistration,
          totals: computePackingListTotals(input.items),
        }
        return updatedDocument
      }),
    )
    return updatedDocument
  }

  function handleFinalizePackingList(documentId) {
    if (!canMutateAppData(currentUser)) {
      return { ok: false, message: 'You have read-only access and cannot finalize packing lists.' }
    }
    const document = invoiceDocuments.find((item) => item.id === documentId)
    if (!document || document.documentType !== 'packing-list') {
      return { ok: false, message: 'Packing list could not be found.' }
    }
    if (!canFinalizePackingList(document)) {
      return { ok: false, message: 'Only draft packing lists can be finalized.' }
    }
    const validationErrors = validatePackingListItems(document.items)
    if (validationErrors.length > 0) {
      return { ok: false, message: validationErrors[0] }
    }
    setInvoiceDocuments((prev) =>
      prev.map((item) =>
        item.id === documentId
          ? {
              ...item,
              status: 'finalized',
              finalizedAt: new Date().toISOString(),
              totals: computePackingListTotals(item.items),
            }
          : item,
      ),
    )
    return {
      ok: true,
      message: `Packing list ${document.documentNumber} finalized. The Mananasi stamp will appear on the printed PDF.`,
    }
  }

  function handleCreateDecorticationAssignment(input) {
    if (
      !canMutateAppData(currentUser) ||
      !currentUserDataEntryPermissions.has('decortication-entry')
    ) {
      return { ok: false, message: 'You do not have permission to create decortication shifts.' }
    }
    const normalizedBatchNumber = normalizeBatchNumber(input.batchNumber)
    const shiftFields = {
      date: input.date,
      machine: input.machine,
      shiftNumber: input.shiftNumber,
    }
    const duplicate = findDuplicateDecorticationShift(decorticationRecords, shiftFields)
    if (duplicate) {
      return { ok: false, message: formatDecorticationShiftConflictMessage(shiftFields) }
    }
    const assignmentId = input.assignmentId ?? `ASG-${Date.now()}`
    const assignment = { ...input, id: assignmentId, batchNumber: normalizedBatchNumber }
    const record = {
      id: `DEC-${Date.now()}`,
      assignmentId,
      date: input.date,
      machine: input.machine,
      shiftNumber: input.shiftNumber,
      batchNumber: normalizedBatchNumber,
      supervisorId: input.supervisorId,
      supervisorName: input.supervisorName,
      operatorIds: input.operatorIds,
      operatorNames: input.operatorNames,
      fibreKg: input.fibreKg ?? 0,
      waterM3: input.waterM3 ?? 0,
      runtimeHours: input.runtimeHours ?? 0,
      leafInputKg: input.leafInputKg ?? 0,
    }
    setDecorticationAssignments((prev) => [assignment, ...prev])
    setDecorticationRecords((prev) => [record, ...prev])
    return { ok: true, message: 'Team assignment saved.' }
  }

  function handleDeleteDecorticationRecord(recordId) {
    if (
      !canMutateAppData(currentUser) ||
      !currentUserDataEntryPermissions.has('decortication-entry')
    ) {
      return { ok: false, message: 'You do not have permission to delete decortication shifts.' }
    }
    const record = decorticationRecords.find((item) => item.id === recordId)
    if (!record) {
      return { ok: false, message: 'Decortication record could not be found.' }
    }
    const linkedDryingRecord = dryingRecords.find((item) => item.decorticationRecordId === recordId)
    if (linkedDryingRecord && linkedDryingRecord.totalDriedKg > 0) {
      return {
        ok: false,
        message:
          'Cannot delete this shift because drying output has already been recorded. Remove or reassign the drying record first.',
      }
    }
    const sourceStockCode = buildStockCode(record.batchNumber, record.machine, 'UBR')
    const hasBrushingActivity =
      brushingStockMovements.some(
        (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
      ) ||
      brushingDailyRecords.some(
        (item) => canonicalizeFibreStockCode(item.sourceStockCode) === sourceStockCode,
      )
    if (hasBrushingActivity) {
      return {
        ok: false,
        message:
          'Cannot delete this shift because its fibre stock has already been used in brushing.',
      }
    }
    setDecorticationRecords((prev) => prev.filter((item) => item.id !== recordId))
    markEntitiesDeleted('decorticationRecords', recordId)
    if (record.assignmentId) {
      setDecorticationAssignments((prev) =>
        prev.filter((item) => item.id !== record.assignmentId),
      )
      markEntitiesDeleted('decorticationAssignments', record.assignmentId)
    }
    if (linkedDryingRecord) {
      setDryingRecords((prev) => prev.filter((item) => item.id !== linkedDryingRecord.id))
      markEntitiesDeleted('dryingRecords', linkedDryingRecord.id)
    }
    return {
      ok: true,
      message: `${record.machine} shift ${record.shiftNumber} on ${formatDisplayDate(record.date)} deleted.`,
    }
  }

  function handleSaveDryingTeamAssignment(input) {
    setDryingAssignments((prev) => {
      const withoutDate = prev.filter((item) => item.date !== input.date)
      return [
        {
          id: `DRY-ASG-${input.date}`,
          date: input.date,
          dryerIds: input.dryerIds,
          dryerNames: input.dryerNames,
          assignedById: input.assignedById,
          assignedByName: input.assignedByName,
        },
        ...withoutDate,
      ]
    })
  }

  function handleSaveBalingTeamAssignment(input) {
    setBalingAssignments((prev) => {
      const withoutDate = prev.filter((item) => item.date !== input.date)
      return [
        {
          id: `BAL-ASG-${input.date}`,
          date: input.date,
          balerIds: input.balerIds,
          balerNames: input.balerNames,
          assignedById: input.assignedById,
          assignedByName: input.assignedByName,
        },
        ...withoutDate,
      ]
    })
  }

  if (!ready) {
    return (
      <div className="login-layout">
        <section className="panel login-panel">
          <h1>Mananasi Fibre App</h1>
          <p>Loading data from server...</p>
        </section>
      </div>
    )
  }

  if (loadStatus === 'error') {
    return (
      <div className="login-layout">
        <section className="panel login-panel">
          <h1>Mananasi Fibre App</h1>
          <p>Could not load data from the server.</p>
          <p className="inline-hint">{syncError || 'Check your connection and try again.'}</p>
          <p className="inline-hint">
            The app will not save changes until data loads successfully, so your stored records stay
            protected.
          </p>
        </section>
      </div>
    )
  }

  if (!authLeadershipId) {
    return (
      <Routes>
        <Route
          path="/login"
          element={
            <LoginPage
              onLoginSuccess={(id) => {
                setAuthLeadershipId(id)
                sessionStorage.setItem(AUTH_SESSION_KEY, id)
              }}
            />
          }
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  return (
    <div className={`app-shell${menuOpen ? ' menu-open' : ''}`}>
      <header className="mobile-bar">
        <button
          type="button"
          className="mobile-menu-button"
          aria-expanded={menuOpen}
          aria-controls="app-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
        <div className="mobile-bar-title">
          <strong>{labelForPath(location.pathname)}</strong>
          <span>{currentUser?.name ?? ''}</span>
        </div>
      </header>
      <aside className="sidebar" id="app-menu">
        <h1>Mananasi Fibre App</h1>
        <p>Production and logistics modules</p>
        <div className="session-box">
          <button type="button" className="logout-button" onClick={handleLogout}>
            Sign out
          </button>
          <p className="session-signed-name">{currentUser?.name ?? '—'}</p>
          {employeeCanSignIn(currentUser, signInAccounts) ? (
            <p>
              <Link to="/account/password" onClick={() => setMenuOpen(false)}>
                Change password
              </Link>
            </p>
          ) : null}
          <p className="backend-sync-status">
            {syncError
              ? `Sync error: ${syncError}`
              : syncing
                ? 'Saving to server...'
                : lastSavedAt
                  ? `Saved ${lastSavedAt.toLocaleTimeString()}`
                  : 'Connected to server'}
          </p>
        </div>
        <AppNav
          allowedPages={allowedPages}
          isAdmin={isAppAdmin(currentUser)}
          dataEntryPermissions={currentUserDataEntryPermissions}
          onNavigate={() => setMenuOpen(false)}
        />
      </aside>
      <main className="content">
        {readOnlyMode ? (
          <p className="read-only-banner">
            Director view: you can browse all pages, but operational data cannot be changed.
          </p>
        ) : null}
        <GatedRoutes allowedPages={allowedPages}>
          <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route
            path="/"
            element={
              <HomePage
                employees={employees}
                records={records}
                clockedInIds={clockedInIds}
                purificationRuns={purificationRuns}
              />
            }
          />
          <Route path="/employees" element={<Navigate to="/attendance" replace />} />
          <Route
            path="/attendance/:section?"
            element={
              <PageSectionProvider basePath="/attendance">
              <AttendancePage
                employees={employees}
                clockedInIds={clockedInIds}
                onRefreshAttendance={handleRefreshAttendance}
                attendanceRefreshing={attendanceRefreshing}
                dateFrom={harvestingDateFrom}
                dateTo={harvestingDateTo}
                getRoleLabel={(role) => getEmployeeRoleLabel(role, customEmployeeRoles)}
                leaveRecords={leaveRecords}
                overUnderTimeRecords={overUnderTimeRecords}
                publicHolidays={publicHolidays}
                payrollApprovals={payrollApprovals}
                onAddLeaveRecord={handleAddLeaveRecord}
                onRemoveLeaveRecord={handleRemoveLeaveRecord}
                onAddOverUnderTimeRecord={handleAddOverUnderTimeRecord}
                onUpdateOverUnderTimeRecord={handleUpdateOverUnderTimeRecord}
                onRemoveOverUnderTimeRecord={handleRemoveOverUnderTimeRecord}
                onAddPublicHoliday={handleAddPublicHoliday}
                onRemovePublicHoliday={handleRemovePublicHoliday}
                readOnly={readOnlyMode}
                canAddEmployee={currentUserDataEntryPermissions.has('employee-add')}
                canOpenEmployeeRecord={allowedPages.has('employees')}
                roleOptions={listEmployeeRoleOptions(customEmployeeRoles)}
                onUpdateEmployeeRole={handleUpdateEmployeeRole}
                canEditEmployeeRole={(employee) =>
                  canEditEmployeeRoleForEmployee(currentUserDataEntryPermissions, employee)
                }
                canClockStaff={currentUserDataEntryPermissions.has('attendance-clock')}
                onClockEmployee={handleClockEmployee}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/account/password"
            element={
              <LeadershipChangePasswordPage
                currentUser={currentUser}
                canSignIn={employeeCanSignIn(currentUser, signInAccounts)}
              />
            }
          />
          <Route
            path="/admin/sign-in-accounts"
            element={
              <LeadershipAccountsPage
                currentUser={currentUser}
                employees={employees}
                signInAccounts={signInAccounts}
                canManageSignIn={canManageSignInAccounts(
                  currentUser,
                  currentUserDataEntryPermissions,
                )}
                onSignInGranted={handleSignInAccountGranted}
                onSignInRemoved={handleSignInAccountRemoved}
              />
            }
          />
          <Route
            path="/employees/new"
            element={
              <AddEmployeePage
                employees={employees}
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                onAddEmployee={handleAddEmployee}
                onAddEmployeeRole={handleAddEmployeeRole}
                onSignInGranted={handleSignInAccountGranted}
                roleOptions={listEmployeeRoleOptions(customEmployeeRoles)}
                pagePermissionOverrides={pagePermissionOverrides}
                dataEntryPermissionOverrides={dataEntryPermissionOverrides}
                onSaveEmployeePageAccess={handleSaveEmployeePageAccess}
                onSaveEmployeeDataEntryPermissions={handleSaveEmployeeDataEntryPermissions}
                onClearEmployeePageAccessOverride={handleClearEmployeePageAccessOverride}
                onClearEmployeeDataEntryPermissionOverride={handleClearEmployeeDataEntryPermissionOverride}
              />
            }
          />
          <Route
            path="/employees/:employeeId"
            element={
              <EmployeeRecordPage
                employees={employees}
                customEmployeeRoles={customEmployeeRoles}
                signInAccounts={signInAccounts}
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                dailyWageRates={getDailyWageRatesFromCompensation(compensationRules)}
                clockedInIds={clockedInIds}
                records={records}
                haulageTrips={haulageTrips}
                decorticationAssignments={decorticationAssignments}
                dryingAssignments={dryingAssignments}
                dryingRecords={dryingRecords}
                brushingStockMovements={brushingStockMovements}
                brushingDailyRecords={brushingDailyRecords}
                purificationRuns={purificationRuns}
                cardingShifts={cardingShifts}
                balingAssignments={balingAssignments}
                balingRecords={balingRecords}
                silageRecords={silageRecords}
              />
            }
          />
          <Route
            path="/employees/:employeeId/edit"
            element={
              <EmployeeEditPage
                employees={employees}
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                signInAccounts={signInAccounts}
                pagePermissionOverrides={pagePermissionOverrides}
                dataEntryPermissionOverrides={dataEntryPermissionOverrides}
                dailyWageRates={getDailyWageRatesFromCompensation(compensationRules)}
                roleOptions={listEmployeeRoleOptions(customEmployeeRoles)}
                onUpdateEmployeeRole={handleUpdateEmployeeRole}
                onSaveEmployeePageAccess={handleSaveEmployeePageAccess}
                onSaveEmployeeDataEntryPermissions={handleSaveEmployeeDataEntryPermissions}
                onUpdateEmployeeProfile={handleUpdateEmployeeProfile}
                onSignInGranted={handleSignInAccountGranted}
              />
            }
          />
          <Route
            path="/customers/:section?"
            element={
              <PageSectionProvider basePath="/customers">
              <CustomersPage
                customers={customers}
                onAddCustomer={handleAddCustomer}
                readOnly={readOnlyMode}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/procurement/:section?"
            element={
              <PageSectionProvider basePath="/procurement">
              <ProcurementPage
                suppliers={suppliers}
                purchaseOrders={purchaseOrders}
                purchaseOrderAuditLog={purchaseOrderAuditLog}
                poApprovalLimits={poApprovalLimits}
                signInEmployees={signInEmployees}
                currentUser={currentUser}
                canManageProcurement={currentUserDataEntryPermissions.has('procurement-entry')}
                canSetApprovalLimits={currentUserDataEntryPermissions.has('procurement-approval-limits')}
                readOnly={readOnlyMode}
                onAddSupplier={handleAddSupplier}
                onUpdateSupplier={handleUpdateSupplier}
                onCreatePurchaseOrder={handleCreatePurchaseOrder}
                onUpdatePurchaseOrder={handleUpdatePurchaseOrder}
                onDeletePurchaseOrder={handleDeletePurchaseOrder}
                onAuthorizePurchaseOrder={handleAuthorizePurchaseOrder}
                onMarkPoItemReceived={handleMarkPoItemReceived}
                onSetPoApprovalLimit={handleSetPoApprovalLimit}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/payroll/:section?"
            element={
              <PageSectionProvider basePath="/payroll">
              <PayrollPage
                currentUser={currentUser}
                employees={employees}
                harvestRecords={records}
                compensationRules={compensationRules}
                payrollAdjustments={payrollAdjustments}
                salaryPayrollAdjustments={salaryPayrollAdjustments}
                payrollApprovals={payrollApprovals}
                overUnderTimeRecords={overUnderTimeRecords}
                onUpdatePayrollAdjustment={handleUpdatePayrollAdjustment}
                onUpdateSalaryPayrollAdjustment={handleUpdateSalaryPayrollAdjustment}
                onApprovePayrollSection={handleApprovePayrollSection}
                onReleasePayrollSection={handleReleasePayrollSection}
                canEditDailyWageRates={currentUserDataEntryPermissions.has('employee-wage-rates')}
                onUpdateDailyWageRate={handleUpdateDailyWageRate}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/harvesting/entry"
            element={
              <HarvestWeightEntryPage
                employees={employees}
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                clockedInIds={clockedInIds}
                activeBatchNumber={activeBatchNumber}
                onSubmitRecord={handleSubmitHarvestRecord}
              />
            }
          />
          <Route
            path="/activities/harvesting/:section?"
            element={
              <PageSectionProvider basePath="/activities/harvesting">
              <HarvestingPage
                employees={employees}
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                records={records}
                compensationRules={compensationRules}
                onSaveCompensationRules={setCompensationRules}
                dateFrom={harvestingDateFrom}
                dateTo={harvestingDateTo}
                onDateFromChange={setHarvestingDateFrom}
                onDateToChange={setHarvestingDateTo}
                selectedBatchFilter={harvestingBatchFilter}
                onSelectedBatchFilterChange={setHarvestingBatchFilter}
                activeBatchNumber={activeBatchNumber}
                onSetActiveBatchNumber={setActiveBatchNumber}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/haulage/:section?"
            element={
              <PageSectionProvider basePath="/activities/haulage">
              <HaulagePage
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                haulageTrips={haulageTrips}
                onCreateTrip={handleCreateHaulageTrip}
                onUpdateTrip={handleUpdateHaulageTrip}
                mileageByDate={mileageByDate}
                onSetMileageForDate={handleSetMileageForDate}
                fuelEntries={fuelEntries}
                onAddFuelEntry={handleAddFuelEntry}
                maintenanceEntries={maintenanceEntries}
                onAddMaintenanceEntry={handleAddMaintenanceEntry}
                dateFrom={haulageDateFrom}
                dateTo={haulageDateTo}
                onDateFromChange={setHaulageDateFrom}
                onDateToChange={setHaulageDateTo}
                selectedBatchFilter={haulageBatchFilter}
                onSelectedBatchFilterChange={setHaulageBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/decortication/:section?"
            element={
              <PageSectionProvider basePath="/activities/decortication">
              <DecorticationPage
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                decorticationAssignments={decorticationAssignments}
                decorticationRecords={decorticationRecords}
                onCreateDecorticationShift={handleCreateDecorticationAssignment}
                onUpdateDecorticationRecord={handleUpdateDecorticationRecord}
                onDeleteDecorticationRecord={handleDeleteDecorticationRecord}
                dryingRecords={dryingRecords}
                dateFrom={decorticationDateFrom}
                dateTo={decorticationDateTo}
                onDateFromChange={setDecorticationDateFrom}
                onDateToChange={setDecorticationDateTo}
                selectedBatchFilter={decorticationBatchFilter}
                onSelectedBatchFilterChange={setDecorticationBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/drying/:section?"
            element={
              <PageSectionProvider basePath="/activities/drying">
              <DryingPage
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                decorticationRecords={decorticationRecords}
                dryingAssignments={dryingAssignments}
                dryingRecords={dryingRecords}
                onAddDryingRecord={handleAddDryingRecord}
                onUpdateDryingRecord={handleUpdateDryingRecord}
                onCancelDryingRecord={handleCancelDryingRecord}
                onSaveDryingTeamAssignment={handleSaveDryingTeamAssignment}
                dateFrom={dryingDateFrom}
                dateTo={dryingDateTo}
                onDateFromChange={setDryingDateFrom}
                onDateToChange={setDryingDateTo}
                selectedBatchFilter={dryingBatchFilter}
                onSelectedBatchFilterChange={setDryingBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/brushing/:section?"
            element={
              <PageSectionProvider basePath="/activities/brushing">
              <BrushingPage
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                dryingRecords={dryingRecords}
                brushingStockMovements={brushingStockMovements}
                brushingDailyRecords={brushingDailyRecords}
                onAddBrushingStockMovement={handleAddBrushingStockMovement}
                onAddBrushingDailyRecord={handleAddBrushingDailyRecord}
                dateFrom={brushingDateFrom}
                dateTo={brushingDateTo}
                onDateFromChange={setBrushingDateFrom}
                onDateToChange={setBrushingDateTo}
                selectedBatchFilter={brushingBatchFilter}
                onSelectedBatchFilterChange={setBrushingBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/purification/:section?"
            element={
              <PageSectionProvider basePath="/activities/purification">
              <PurificationPage
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                purificationRuns={purificationRuns}
                purificationReceipts={purificationReceipts}
                looseStockOptions={availableLooseStockOptions}
                receivableStockOptions={invoiceStockCatalog}
                balingRecords={balingRecords}
                onSavePurificationRun={handleSavePurificationRun}
                onRecordPurificationOutput={handleRecordPurificationOutput}
                onClearPurificationOutput={handleClearPurificationOutput}
                onDeletePurificationRun={handleDeletePurificationRun}
                onSavePurificationReceipt={handleSavePurificationReceipt}
                onDeletePurificationReceipt={handleDeletePurificationReceipt}
                dateFrom={purificationDateFrom}
                dateTo={purificationDateTo}
                onDateFromChange={setPurificationDateFrom}
                onDateToChange={setPurificationDateTo}
                selectedBatchFilter={purificationBatchFilter}
                onSelectedBatchFilterChange={setPurificationBatchFilter}
                availableBatches={availableBatchNumbers}
                canClockStaff={currentUserDataEntryPermissions.has('attendance-clock')}
                onClockEmployee={handleClockEmployee}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/carding/:section?"
            element={
              <PageSectionProvider basePath="/activities/carding">
              <CardingPage
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                cardingShifts={cardingShifts}
                cuttingRecords={cuttingRecords}
                looseStockOptions={availableLooseStockOptions}
                onSaveCuttingRecord={handleSaveCuttingRecord}
                onDeleteCuttingRecord={handleDeleteCuttingRecord}
                onSaveCardingShift={handleSaveCardingShift}
                onDeleteCardingShift={handleDeleteCardingShift}
                onSaveCardingLine={handleSaveCardingLine}
                onDeleteCardingLine={handleDeleteCardingLine}
                onPrintCardingLabels={handlePrintCardingLabels}
                dateFrom={cardingDateFrom}
                dateTo={cardingDateTo}
                onDateFromChange={setCardingDateFrom}
                onDateToChange={setCardingDateTo}
                selectedBatchFilter={cardingBatchFilter}
                onSelectedBatchFilterChange={setCardingBatchFilter}
                availableBatches={availableBatchNumbers}
                canClockStaff={currentUserDataEntryPermissions.has('attendance-clock')}
                onClockEmployee={handleClockEmployee}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/baling/:section?"
            element={
              <PageSectionProvider basePath="/activities/baling">
              <BalingPage
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                employees={employees}
                clockedInIds={clockedInIds}
                availableLooseStockOptions={availableLooseStockOptions}
                balingAssignments={balingAssignments}
                balingRecords={balingRecords}
                onCreateBales={handleCreateBales}
                onSaveBalingTeamAssignment={handleSaveBalingTeamAssignment}
                dateFrom={balingDateFrom}
                dateTo={balingDateTo}
                onDateFromChange={setBalingDateFrom}
                onDateToChange={setBalingDateTo}
                selectedBatchFilter={balingBatchFilter}
                onSelectedBatchFilterChange={setBalingBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/silage-production/:section?"
            element={
              <PageSectionProvider basePath="/activities/silage-production">
              <SilageProductionPage
                currentUser={currentUser}
                currentUserDataEntryPermissions={currentUserDataEntryPermissions}
                dataEntryPermissionOverrides={dataEntryPermissionOverrides}
                employees={employees}
                clockedInIds={clockedInIds}
                silageRecords={silageRecords}
                onCreateSilageStock={handleCreateSilageStock}
                dateFrom={silageDateFrom}
                dateTo={silageDateTo}
                onDateFromChange={setSilageDateFrom}
                onDateToChange={setSilageDateTo}
                selectedBatchFilter={silageBatchFilter}
                onSelectedBatchFilterChange={setSilageBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/invoicing/:section?"
            element={
              <PageSectionProvider basePath="/activities/invoicing">
              <InvoicingPage
                customers={customers}
                invoiceDocuments={invoiceDocuments}
                invoiceStockCatalog={invoiceStockCatalog}
                onCreateDocument={handleCreateInvoiceDocument}
                onUpdateDocument={handleUpdateInvoiceDocument}
                onFinalizeDocument={handleFinalizeInvoiceDocument}
                onConvertToInvoice={handleConvertProformaToInvoice}
                onConvertToPackingList={handleConvertInvoiceToPackingList}
                onUpdatePackingList={handleUpdatePackingList}
                onFinalizePackingList={handleFinalizePackingList}
                onDeleteDocument={handleDeleteInvoiceDocument}
                readOnly={readOnlyMode}
                canEditFinalizedInvoices={canEditFinalizedInvoices}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="/activities/harvesting/records/:personId"
            element={<HarvestingRecordPage employees={employees} records={records} />}
          />
          <Route
            path="/activities/harvesting/daily/:date"
            element={<HarvestingDailyPage employees={employees} records={records} />}
          />
          {activityModules
            .filter(
              (activity) =>
                activity.id !== 'harvesting' &&
                activity.id !== 'haulage' &&
                activity.id !== 'decortication' &&
                activity.id !== 'drying' &&
                activity.id !== 'brushing' &&
                activity.id !== 'purification' &&
                activity.id !== 'carding' &&
                activity.id !== 'baling' &&
                activity.id !== 'silage-production' &&
                activity.id !== 'invoicing',
            )
            .map((activity) => (
            <Route
              key={activity.id}
              path={`/activities/${activity.id}`}
              element={<ActivityPage name={activity.name} summary={activity.summary} />}
            />
            ))}
          <Route
            path="/stock/:section?"
            element={
              <PageSectionProvider basePath="/stock">
              <StockPage
                currentUser={currentUser}
                employees={employees}
                dataEntryPermissionOverrides={dataEntryPermissionOverrides}
                dryingRecords={dryingRecords}
                brushingStockMovements={brushingStockMovements}
                brushingDailyRecords={brushingDailyRecords}
                purificationRuns={purificationRuns}
                purificationReceipts={purificationReceipts}
                cuttingRecords={cuttingRecords}
                cardingShifts={cardingShifts}
                stockCreations={stockCreations}
                stockDeletions={stockDeletions}
                balingRecords={balingRecords}
                silageRecords={silageRecords}
                invoiceStockIssues={invoiceStockIssues}
                invoiceDocuments={invoiceDocuments}
                onDeleteBaledStock={handleDeleteBaledStock}
                onDeleteSilageStock={handleDeleteSilageStock}
                onDeleteLooseStock={handleDeleteLooseStock}
                onUndoStockDeletion={handleUndoStockDeletion}
                onApplyStockLineDelete={handleApplyStockLineDelete}
                onCreateStock={handleCreateStock}
                onDeleteStockCreation={handleDeleteStockCreation}
                dateFrom={stockDateFrom}
                dateTo={stockDateTo}
                onDateFromChange={setStockDateFrom}
                onDateToChange={setStockDateTo}
                selectedBatchFilter={stockBatchFilter}
                onSelectedBatchFilterChange={setStockBatchFilter}
                availableBatches={availableBatchNumbers}
              />
              </PageSectionProvider>
            }
          />
          <Route
            path="*"
            element={
              <HomePage
                employees={employees}
                records={records}
                clockedInIds={clockedInIds}
                purificationRuns={purificationRuns}
              />
            }
          />
        </Routes>
        </GatedRoutes>
      </main>
    </div>
  )
}

export default App
