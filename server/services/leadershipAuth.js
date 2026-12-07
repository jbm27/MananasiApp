import { createHash } from 'crypto'
import {
  getAppState,
  grantSignInAccountRecord,
  revokeSignInAccountRecord,
} from '../stateStore.js'
import {
  deleteLeadershipPasswordHash,
  getLeadershipPasswordHashes,
  setLeadershipPasswordHash,
} from './leadershipAuthStore.js'

// Keep in sync with client name sorting in src/employeeFields.js (compareEmployeesByName).
function compareEmployeesByName(a, b) {
  return String(a?.name ?? '').localeCompare(String(b?.name ?? ''), undefined, {
    sensitivity: 'base',
  })
}

const leadershipTeamEmployeeIds = new Set(['0001', '0008', '0013', '0003', '0012', '0015'])

export function buildLoginUsername(displayName) {
  return String(displayName ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9.]+/g, '')
}

export function sha256Hex(message) {
  return createHash('sha256').update(String(message)).digest('hex')
}

function isBuiltInSignInMember(employee) {
  if (!employee || employee.role === 'inactive') {
    return false
  }
  if (leadershipTeamEmployeeIds.has(employee.id)) {
    return true
  }
  return ['admin', 'harvesting-manager', 'production-manager', 'director'].includes(employee.role)
}

function grantedSignInIds(data) {
  const deleted = new Set(
    (Array.isArray(data?.deletedEntityIds?.signInAccounts) ? data.deletedEntityIds.signInAccounts : []).map(
      String,
    ),
  )
  const rows = Array.isArray(data?.signInAccounts) ? data.signInAccounts : []
  return new Set(
    rows
      .map((item) => String(item?.id ?? '').trim())
      .filter((id) => id && !deleted.has(id)),
  )
}

function canSignIn(employee, grantedIds) {
  if (!employee || employee.role === 'inactive') {
    return false
  }
  if (isBuiltInSignInMember(employee)) {
    return true
  }
  return grantedIds.has(String(employee.id))
}

function actorMayManageSignIn(actor, data) {
  if (!actor || actor.role === 'inactive' || actor.role === 'director') {
    return false
  }
  if (actor.role === 'admin') {
    return true
  }
  const override = data?.dataEntryPermissionOverrides?.[actor.id]
  return Array.isArray(override) && override.includes('employee-sign-in')
}

async function loadAuthContext() {
  const state = await getAppState()
  const data = state?.data ?? {}
  const employees = Array.isArray(data.employees) ? data.employees : []
  return { data, employees, grantedIds: grantedSignInIds(data) }
}

async function verifyActorPassword(employeeId, password) {
  const context = await loadAuthContext()
  const member = context.employees.find((employee) => employee.id === employeeId)
  if (!member || !canSignIn(member, context.grantedIds)) {
    return { ok: false, error: 'That account cannot manage sign-in.' }
  }

  const hashes = await getLeadershipPasswordHashes()
  const storedHash = hashes[employeeId]
  const builtIn = isBuiltInSignInMember(member)
  if (storedHash) {
    if (sha256Hex(password) !== storedHash) {
      return { ok: false, error: 'Current password is incorrect.' }
    }
  } else if (!builtIn) {
    return { ok: false, error: 'Set your own password before managing other accounts.' }
  } else if (String(password ?? '').trim() !== '') {
    return {
      ok: false,
      error: 'No password is set yet. Leave the current password blank to set your first password.',
    }
  }

  return { ok: true, member, ...context, hashes }
}

function assertPasswordPair(newPassword, confirmPassword) {
  if (newPassword !== confirmPassword) {
    return { ok: false, error: 'Passwords do not match.' }
  }
  if (String(newPassword ?? '').length < 6) {
    return { ok: false, error: 'Use at least 6 characters.' }
  }
  return { ok: true }
}

export async function changeLeadershipPasswordForUser({
  employeeId,
  currentPassword,
  newPassword,
  confirmPassword,
}) {
  const actor = await verifyActorPassword(employeeId, currentPassword)
  if (!actor.ok) {
    return actor
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: 'New passwords do not match.' }
  }
  if (String(newPassword).length < 6) {
    return { ok: false, error: 'Use at least 6 characters.' }
  }

  await setLeadershipPasswordHash(employeeId, sha256Hex(String(newPassword)))
  return { ok: true }
}

export async function verifyLeadershipLogin(username, password) {
  const normalized = buildLoginUsername(username)
  if (!normalized) {
    return { ok: false, error: 'Enter your username.' }
  }

  const { employees, grantedIds } = await loadAuthContext()
  const member = employees.find(
    (employee) => canSignIn(employee, grantedIds) && buildLoginUsername(employee.name) === normalized,
  )
  if (!member) {
    return { ok: false, error: 'That username was not found.' }
  }

  const hashes = await getLeadershipPasswordHashes()
  const storedHash = hashes[member.id]
  const grantedOnly = grantedIds.has(String(member.id)) && !isBuiltInSignInMember(member)
  if (grantedOnly && !storedHash) {
    return { ok: false, error: 'No password has been saved for this account yet.' }
  }
  if (storedHash) {
    const attempt = sha256Hex(password)
    if (attempt !== storedHash) {
      return { ok: false, error: 'Incorrect password.' }
    }
  } else if (String(password ?? '').trim() !== '') {
    return {
      ok: false,
      error:
        'No password has been saved for this account yet. Sign in once with a blank password.',
    }
  }

  return {
    ok: true,
    employee: {
      id: member.id,
      name: member.name,
      role: member.role,
    },
  }
}

async function verifySignInManager(actorEmployeeId, actorPassword) {
  const actor = await verifyActorPassword(actorEmployeeId, actorPassword)
  if (!actor.ok) {
    return actor
  }
  if (!actorMayManageSignIn(actor.member, actor.data)) {
    return { ok: false, error: 'You do not have permission to manage sign-in accounts.' }
  }
  return actor
}

function accountRow(employee, actor, grantedIds, hashes) {
  const builtIn = isBuiltInSignInMember(employee)
  const isAdmin = actor.role === 'admin'
  return {
    employeeId: employee.id,
    name: employee.name,
    username: buildLoginUsername(employee.name),
    hasPassword: Boolean(hashes[employee.id]),
    builtIn,
    canSetPassword: isAdmin || !builtIn,
    canRemove: !builtIn && grantedIds.has(String(employee.id)),
  }
}

export async function listLeadershipAccountsForAdmin(adminEmployeeId, adminPassword) {
  const actor = await verifySignInManager(adminEmployeeId, adminPassword)
  if (!actor.ok) {
    return actor
  }

  const accounts = actor.employees
    .filter((employee) => canSignIn(employee, actor.grantedIds))
    .sort(compareEmployeesByName)
    .map((employee) => accountRow(employee, actor.member, actor.grantedIds, actor.hashes))

  return { ok: true, accounts }
}

export async function setLeadershipPasswordForAdmin({
  adminEmployeeId,
  adminPassword,
  targetEmployeeId,
  newPassword,
  confirmPassword,
}) {
  const actor = await verifySignInManager(adminEmployeeId, adminPassword)
  if (!actor.ok) {
    return actor
  }

  const target = actor.employees.find((employee) => employee.id === targetEmployeeId)
  if (!target || !canSignIn(target, actor.grantedIds)) {
    return { ok: false, error: 'That person does not have a sign-in account.' }
  }
  if (actor.member.role !== 'admin' && isBuiltInSignInMember(target)) {
    return {
      ok: false,
      error: 'An administrator sets passwords for the original sign-in accounts.',
    }
  }
  const passwordCheck = assertPasswordPair(newPassword, confirmPassword)
  if (!passwordCheck.ok) {
    return passwordCheck
  }

  await setLeadershipPasswordHash(targetEmployeeId, sha256Hex(String(newPassword)))
  return { ok: true }
}

export async function grantSignInAccount({
  actorEmployeeId,
  actorPassword,
  targetEmployeeId,
  newPassword,
  confirmPassword,
}) {
  const actor = await verifySignInManager(actorEmployeeId, actorPassword)
  if (!actor.ok) {
    return actor
  }

  const target = actor.employees.find((employee) => employee.id === targetEmployeeId)
  if (!target) {
    return { ok: false, error: 'That employee is not on the server yet.' }
  }
  if (target.role === 'inactive') {
    return { ok: false, error: 'An inactive employee cannot have a sign-in account.' }
  }
  if (canSignIn(target, actor.grantedIds)) {
    return {
      ok: false,
      error: 'This person already has a sign-in account. Set a new password from the list.',
    }
  }
  const username = buildLoginUsername(target.name)
  if (!username) {
    return { ok: false, error: 'This employee needs a name before a username can be created.' }
  }
  const taken = actor.employees.some(
    (employee) =>
      employee.id !== target.id &&
      canSignIn(employee, actor.grantedIds) &&
      buildLoginUsername(employee.name) === username,
  )
  if (taken) {
    return {
      ok: false,
      error: `Another sign-in account already uses the username ${username}. Use a more specific employee name.`,
    }
  }
  const passwordCheck = assertPasswordPair(newPassword, confirmPassword)
  if (!passwordCheck.ok) {
    return passwordCheck
  }

  await setLeadershipPasswordHash(target.id, sha256Hex(String(newPassword)))
  await grantSignInAccountRecord(target.id)
  return { ok: true, username, employeeId: target.id }
}

export async function revokeSignInAccount({ actorEmployeeId, actorPassword, targetEmployeeId }) {
  const actor = await verifySignInManager(actorEmployeeId, actorPassword)
  if (!actor.ok) {
    return actor
  }

  const target = actor.employees.find((employee) => employee.id === targetEmployeeId)
  if (!target || !actor.grantedIds.has(String(targetEmployeeId)) || isBuiltInSignInMember(target)) {
    return { ok: false, error: 'That sign-in account cannot be removed here.' }
  }

  await deleteLeadershipPasswordHash(targetEmployeeId)
  await revokeSignInAccountRecord(targetEmployeeId)
  return { ok: true }
}
