import assert from 'node:assert/strict'
import { mergeEmployeeRecords, mergeIncomingAppState, mergeRecordsById } from '../stateMerge.js'

const current = {
  invoiceDocuments: [{ id: 'INV-1', documentNumber: '1001' }],
  records: [{ id: 'H-1', kg: 10 }],
  mileageByDate: { '2026-07-01': 12 },
  purchaseOrders: [{ id: 'PO-1', poNumber: 'PO-1001' }],
  purchaseOrderAuditLog: [],
  deletedEntityIds: {},
}

const incoming = {
  invoiceDocuments: [{ id: 'INV-2', documentNumber: '1002' }],
  records: [{ id: 'H-1', kg: 15 }, { id: 'H-2', kg: 8 }],
  mileageByDate: { '2026-07-02': 5 },
  purchaseOrders: [],
  purchaseOrderAuditLog: [
    { id: 'AUD-1', action: 'deleted', poId: 'PO-1', poNumber: 'PO-1001' },
  ],
}

const merged = mergeIncomingAppState(current, incoming)

assert.equal(merged.invoiceDocuments.length, 2, 'invoices must union-merge')
assert.ok(merged.invoiceDocuments.some((item) => item.id === 'INV-1'))
assert.ok(merged.invoiceDocuments.some((item) => item.id === 'INV-2'))
assert.equal(merged.records.find((item) => item.id === 'H-1').kg, 15)
assert.ok(merged.records.some((item) => item.id === 'H-2'))
assert.equal(merged.mileageByDate['2026-07-01'], 12)
assert.equal(merged.mileageByDate['2026-07-02'], 5)
assert.equal(merged.purchaseOrders.length, 0, 'deleted POs must stay deleted')
assert.deepEqual(merged.deletedEntityIds.purchaseOrders, ['PO-1'])

assert.deepEqual(
  mergeRecordsById([{ id: 'A' }], null).map((item) => item.id),
  ['A'],
)
assert.deepEqual(
  mergeRecordsById([{ id: 'A' }], []).map((item) => item.id),
  ['A'],
)
assert.deepEqual(
  mergeRecordsById(
    [{ id: 'R-1', baseWageKes: 550, incentiveKes: 320 }],
    [{ id: 'R-1', incentiveKes: 500 }],
    (item) => item.id,
    (currentItem, incomingItem) => ({ ...currentItem, ...incomingItem }),
  ),
  [{ id: 'R-1', baseWageKes: 550, incentiveKes: 500 }],
)

const savedRole = mergeEmployeeRecords(
  {
    id: '0104',
    name: 'Brian',
    role: 'reactor-operator',
    position: 'Reactor Operator',
    roleHistory: [
      { effectiveDate: '2000-01-01', role: 'harvester' },
      { effectiveDate: '2026-12-01', role: 'reactor-operator', updatedAt: '2026-12-01T09:00:00.000Z' },
    ],
  },
  {
    id: '0104',
    name: 'Brian',
    role: 'harvester',
    position: 'Harvester',
    phone: '0700',
  },
)
assert.equal(savedRole.role, 'reactor-operator')
assert.equal(savedRole.position, 'Reactor Operator')
assert.equal(savedRole.phone, '0700')

const newerRole = mergeEmployeeRecords(savedRole, {
  id: '0104',
  name: 'Brian',
  role: 'carding-attendant',
  position: 'Carding Attendant',
  phone: '0700',
  roleHistory: [
    { effectiveDate: '2000-01-01', role: 'harvester' },
    { effectiveDate: '2026-12-01', role: 'carding-attendant', updatedAt: '2026-12-01T10:00:00.000Z' },
  ],
})
assert.equal(newerRole.role, 'carding-attendant')

const olderCopy = mergeEmployeeRecords(newerRole, {
  ...newerRole,
  role: 'reactor-operator',
  position: 'Reactor Operator',
  roleHistory: savedRole.roleHistory,
})
assert.equal(olderCopy.role, 'carding-attendant')
assert.equal(olderCopy.position, 'Carding Attendant')

const mergedEmployees = mergeIncomingAppState(
  { employees: [savedRole] },
  { employees: [{ id: '0104', name: 'Brian', role: 'harvester' }] },
)
assert.equal(mergedEmployees.employees[0].role, 'reactor-operator')

console.log('stateMerge safeguards ok')
