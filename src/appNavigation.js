/** Left-menu groups. Children are the old dropdowns, each on its own page. */

export const APP_NAV = [
  { id: 'dashboard', label: 'Dashboard', path: '/', page: 'dashboard' },
  {
    id: 'attendance',
    label: 'Attendance',
    path: '/attendance',
    page: 'attendance',
    children: [
      { id: 'register', label: 'Register', path: '/attendance/register' },
      { id: 'leave', label: 'Record leave', path: '/attendance/leave' },
      { id: 'overtime', label: 'Record under/overtime', path: '/attendance/overtime' },
      { id: 'holidays', label: 'Public holidays', path: '/attendance/holidays' },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    path: '/payroll',
    page: 'payroll',
    children: [
      { id: 'wage-rates', label: 'Daily wage rates', path: '/payroll/wage-rates' },
      { id: 'advances', label: 'Advances', path: '/payroll/advances' },
      { id: 'wages', label: 'Wages', path: '/payroll/wages' },
      { id: 'salaries', label: 'Salaries', path: '/payroll/salaries' },
      { id: 'exceptions', label: 'Attendance exceptions', path: '/payroll/exceptions' },
    ],
  },
  {
    id: 'sign-in',
    label: 'Sign-in accounts',
    path: '/admin/sign-in-accounts',
    adminOnly: true,
    permission: 'employee-sign-in',
  },
  {
    id: 'customers',
    label: 'Customers',
    path: '/customers',
    page: 'customers',
    children: [{ id: 'add', label: 'Add customer', path: '/customers/add' }],
  },
  {
    id: 'procurement',
    label: 'Procurement',
    path: '/procurement',
    page: 'procurement',
    children: [
      { id: 'add-supplier', label: 'Add supplier', path: '/procurement/add-supplier' },
      { id: 'approval-limits', label: 'Approval limits', path: '/procurement/approval-limits' },
      { id: 'create-po', label: 'Create purchase order', path: '/procurement/create-po' },
      { id: 'my-approvals', label: 'My pending approvals', path: '/procurement/my-approvals' },
      { id: 'register', label: 'Purchase order register', path: '/procurement/register' },
      { id: 'deletion-audit', label: 'Deletion audit', path: '/procurement/deletion-audit' },
      { id: 'cost-allocation', label: 'Cost allocation summary', path: '/procurement/cost-allocation' },
    ],
  },
  {
    id: 'stock',
    label: 'Stock',
    path: '/stock',
    page: 'stock',
    children: [
      { id: 'create', label: 'Create stock', path: '/stock/create', permission: 'stock-create' },
      { id: 'movements', label: 'Stock movements', path: '/stock/movements' },
    ],
  },
  {
    id: 'harvesting',
    label: 'Harvesting',
    path: '/activities/harvesting',
    page: 'harvesting',
    children: [
      { id: 'entry', label: 'Record harvest weights', path: '/activities/harvesting/entry', permission: 'harvesting-entry' },
      { id: 'batch', label: 'Batch assignment', path: '/activities/harvesting/batch' },
      { id: 'compensation', label: 'Compensation settings', path: '/activities/harvesting/compensation' },
      { id: 'supervisors', label: 'Harvesting supervisors', path: '/activities/harvesting/supervisors' },
      { id: 'summary', label: 'Harvesting summary', path: '/activities/harvesting/summary' },
      { id: 'harvesters', label: 'Harvesters', path: '/activities/harvesting/harvesters' },
    ],
  },
  {
    id: 'haulage',
    label: 'Haulage',
    path: '/activities/haulage',
    page: 'haulage',
    children: [
      { id: 'create-trip', label: 'Create trip', path: '/activities/haulage/create-trip' },
      { id: 'mileage', label: 'Daily mileage allocation', path: '/activities/haulage/mileage' },
      { id: 'fuel', label: 'Fuel entry', path: '/activities/haulage/fuel' },
      { id: 'maintenance', label: 'Maintenance / repair entry', path: '/activities/haulage/maintenance' },
      { id: 'fuel-history', label: 'Fuel history', path: '/activities/haulage/fuel-history' },
      { id: 'maintenance-history', label: 'Maintenance history', path: '/activities/haulage/maintenance-history' },
      { id: 'trips', label: 'Trip records', path: '/activities/haulage/trips' },
    ],
  },
  {
    id: 'decortication',
    label: 'Decortication',
    path: '/activities/decortication',
    page: 'decortication',
    children: [
      { id: 'assign-team', label: 'Assign team', path: '/activities/decortication/assign-team' },
      { id: 'machine-summary', label: 'Machine summary', path: '/activities/decortication/machine-summary' },
      { id: 'records', label: 'Decortication records', path: '/activities/decortication/records' },
      { id: 'attendance', label: 'Employee attendance summary', path: '/activities/decortication/attendance' },
    ],
  },
  {
    id: 'drying',
    label: 'Drying',
    path: '/activities/drying',
    page: 'drying',
    children: [
      { id: 'record-output', label: 'Record drying output', path: '/activities/drying/record-output' },
      { id: 'records', label: 'Drying records', path: '/activities/drying/records' },
      { id: 'attendance', label: 'Employee attendance summary', path: '/activities/drying/attendance' },
    ],
  },
  {
    id: 'brushing',
    label: 'Brushing',
    path: '/activities/brushing',
    page: 'brushing',
    children: [
      { id: 'stock-movement', label: 'UBR stock movement', path: '/activities/brushing/stock-movement' },
      { id: 'daily-output', label: 'Record daily output', path: '/activities/brushing/daily-output' },
      { id: 'daily-summary', label: 'Daily brushing summary', path: '/activities/brushing/daily-summary' },
      { id: 'attendance', label: 'Employee attendance summary', path: '/activities/brushing/attendance' },
    ],
  },
  {
    id: 'purification',
    label: 'Purification',
    path: '/activities/purification',
    page: 'purification',
    children: [
      { id: 'stock-received', label: 'Stock received', path: '/activities/purification/stock-received' },
      { id: 'create-run', label: 'Create run', path: '/activities/purification/create-run' },
      { id: 'dried-output', label: 'Record dried output', path: '/activities/purification/dried-output' },
      { id: 'runs', label: 'Runs', path: '/activities/purification/runs' },
      { id: 'attendance', label: 'Attendance', path: '/activities/purification/attendance' },
      { id: 'clock', label: 'Clock the reactor team', path: '/activities/purification/clock', permission: 'attendance-clock' },
    ],
  },
  {
    id: 'carding',
    label: 'Cutting and carding',
    path: '/activities/carding',
    page: 'carding',
    children: [
      { id: 'cut', label: 'Cut fibre', path: '/activities/carding/cut' },
      { id: 'start-shift', label: 'Start shift', path: '/activities/carding/start-shift' },
      { id: 'record-output', label: 'Record output', path: '/activities/carding/record-output' },
      { id: 'shifts', label: 'Shifts', path: '/activities/carding/shifts' },
      { id: 'attendance', label: 'Attendance', path: '/activities/carding/attendance' },
      { id: 'clock', label: 'Clock the carding team', path: '/activities/carding/clock', permission: 'attendance-clock' },
    ],
  },
  {
    id: 'baling',
    label: 'Baling',
    path: '/activities/baling',
    page: 'baling',
    children: [
      { id: 'create', label: 'Create bales', path: '/activities/baling/create' },
      { id: 'attendance', label: 'Employee attendance summary', path: '/activities/baling/attendance' },
    ],
  },
  {
    id: 'silage-production',
    label: 'Silage Production',
    path: '/activities/silage-production',
    page: 'silage-production',
    children: [
      { id: 'create', label: 'Create silage stock', path: '/activities/silage-production/create' },
      { id: 'attendance', label: 'Silage attendance records', path: '/activities/silage-production/attendance' },
    ],
  },
  {
    id: 'invoicing',
    label: 'Invoicing',
    path: '/activities/invoicing',
    page: 'invoicing',
    children: [
      { id: 'create-document', label: 'Create document', path: '/activities/invoicing/create-document' },
      { id: 'packing-list', label: 'Edit packing list', path: '/activities/invoicing/packing-list' },
      { id: 'register', label: 'Document register', path: '/activities/invoicing/register' },
    ],
  },
  {
    id: 'worker-transport',
    label: 'Worker transport',
    path: '/activities/worker-transport',
    page: 'worker-transport',
  },
]

export function labelForPath(pathname) {
  const path = pathname || '/'
  for (const item of APP_NAV) {
    const child = (item.children ?? []).find((entry) => entry.path === path)
    if (child) {
      return child.label
    }
  }
  for (const item of APP_NAV) {
    if (item.path === '/' ? path === '/' : path === item.path || path.startsWith(`${item.path}/`)) {
      return item.label
    }
  }
  if (path.startsWith('/employees')) {
    return 'Employee'
  }
  if (path.startsWith('/account/password')) {
    return 'Change password'
  }
  if (path.startsWith('/admin/sign-in-accounts')) {
    return 'Sign-in accounts'
  }
  return 'Mananasi'
}
