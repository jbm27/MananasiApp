import { createContext, useContext } from 'react'

export const PageSectionContext = createContext({
  section: null,
  openSection: () => {},
})

export function usePageSection() {
  return useContext(PageSectionContext)
}

/** collapsible = old dropdown, hidden = another page is open, page = this function's own page. */
export function useSectionFrame(sectionId) {
  const { section } = usePageSection()
  if (section === null || !sectionId) {
    return 'collapsible'
  }
  if (section !== sectionId) {
    return 'hidden'
  }
  return 'page'
}
