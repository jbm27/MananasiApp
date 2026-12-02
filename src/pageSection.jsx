import { useCallback, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PageSectionContext } from './pageSection.js'

export function PageSectionProvider({ basePath, children }) {
  const params = useParams()
  const navigate = useNavigate()
  const section = params.section ?? ''
  const openSection = useCallback(
    (id) => {
      navigate(id ? `${basePath}/${id}` : basePath)
    },
    [basePath, navigate],
  )
  const value = useMemo(() => ({ section, openSection }), [section, openSection])
  return <PageSectionContext.Provider value={value}>{children}</PageSectionContext.Provider>
}
