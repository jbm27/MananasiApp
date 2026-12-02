import { useSectionFrame } from './pageSection.js'

export default function CollapsibleSection({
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
        {!canExpand ? <div className="section-denied">{deniedMessage}</div> : <div className="section-content">{children}</div>}
      </section>
    )
  }
  return (
    <section className="collapsible-section">
      <button type="button" className="section-toggle" onClick={onToggle} disabled={!canExpand}>
        <span>{title}</span>
        <span>{isOpen ? '▾' : '▸'}</span>
      </button>
      {!canExpand && <div className="section-denied">{deniedMessage}</div>}
      {isOpen && <div className="section-content">{children}</div>}
    </section>
  )
}
