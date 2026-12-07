import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { APP_NAV } from './appNavigation.js'

export default function AppNav({ allowedPages, isAdmin, dataEntryPermissions, onNavigate }) {
  const { pathname } = useLocation()
  const [forced, setForced] = useState({})

  return (
    <nav>
      {APP_NAV.map((item) => {
        if (
          item.adminOnly &&
          !isAdmin &&
          !(item.permission && dataEntryPermissions.has(item.permission))
        ) {
          return null
        }
        if (item.page && !allowedPages.has(item.page)) {
          return null
        }
        const children = (item.children ?? []).filter(
          (child) => !child.permission || dataEntryPermissions.has(child.permission),
        )
        if (children.length === 0) {
          return (
            <NavLink key={item.id} to={item.path} end onClick={onNavigate}>
              {item.label}
            </NavLink>
          )
        }
        const matches = pathname === item.path || pathname.startsWith(`${item.path}/`)
        const expanded = forced[item.id] ?? matches
        return (
          <div key={item.id} className="nav-group">
            <div className="nav-group-row">
              <NavLink to={item.path} end onClick={onNavigate}>
                {item.label}
              </NavLink>
              <button
                type="button"
                className="nav-group-toggle"
                aria-expanded={expanded}
                aria-label={`${expanded ? 'Hide' : 'Show'} ${item.label} pages`}
                onClick={() =>
                  setForced((prev) => ({
                    ...prev,
                    [item.id]: !expanded,
                  }))
                }
              >
                {expanded ? '▾' : '▸'}
              </button>
            </div>
            {expanded ? (
              <div className="nav-sub">
                {children.map((child) => (
                  <NavLink key={child.path} to={child.path} end onClick={onNavigate}>
                    {child.label}
                  </NavLink>
                ))}
              </div>
            ) : null}
          </div>
        )
      })}
    </nav>
  )
}
