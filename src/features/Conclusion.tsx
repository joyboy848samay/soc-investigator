import { useState } from 'react'
import { Clipboard, Copy, Download, FileText } from 'lucide-react'
import type { AnalystConclusion, ConclusionVerdict } from '../domain/model'
import { conclusionVerdicts } from '../domain/model'
import { formatConclusionText } from '../domain/conclusion'
import { downloadText } from '../platform/files'
import { Button, IconButton } from '../components/ui'

const sections: { key: keyof Omit<AnalystConclusion, 'verdict'>; label: string; hint: string }[] = [
  { key: 'summary', label: 'Investigation summary', hint: 'What happened and what the investigation established.' },
  { key: 'reasoning', label: 'Conclusion and reasoning', hint: 'The evidence and reasoning behind the current conclusion.' },
  { key: 'recommendations', label: 'Recommendations', hint: 'Follow-up actions, monitoring or improvements.' },
]

export function ConclusionEditor({ value, change, saveStatus, disabled = false }: { value: AnalystConclusion; change: (value: AnalystConclusion) => void; saveStatus?: string; disabled?: boolean }) {
  const [copyStatus, setCopyStatus] = useState('')
  const conclusion = value
  function update(changes: Partial<AnalystConclusion>) { change({ ...conclusion, ...changes }) }
  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopyStatus(`${label} copied`)
    } catch {
      setCopyStatus('Clipboard unavailable. Select the text and copy it manually.')
    }
  }
  function exportText() {
    downloadText(formatConclusionText(conclusion), 'soc-investigator-conclusion.txt')
    setCopyStatus('Conclusion exported')
  }

  return <div className="conclusion-editor">
    <div className="conclusion-actions">
      <Button disabled={disabled} onClick={() => void copy('Conclusion', formatConclusionText(conclusion))}><Clipboard />Copy conclusion</Button>
      <Button disabled={disabled} onClick={exportText}><Download />Export TXT</Button>
    </div>
    <div className="conclusion-status" aria-live="polite">{saveStatus || copyStatus || 'All fields are optional.'}</div>
    <section className="conclusion-verdict">
      <label htmlFor="conclusion-verdict">Verdict</label>
      <select id="conclusion-verdict" value={conclusion.verdict} disabled={disabled} onChange={event => update({ verdict: event.target.value as ConclusionVerdict })}>
        {conclusionVerdicts.map(verdict => <option key={verdict}>{verdict}</option>)}
      </select>
      <p>Choose a working verdict or leave it as Not determined.</p>
    </section>
    <div className="conclusion-sections">
      {sections.map(({ key, label, hint }) => <section className="conclusion-section" key={key}>
        <div className="conclusion-section-head"><div><label htmlFor={`conclusion-${key}`}>{label}</label><p>{hint}</p></div>
          <IconButton label={`Copy ${label}`} icon={Copy} onClick={() => void copy(label, conclusion[key])} />
        </div>
        <textarea id={`conclusion-${key}`} value={conclusion[key]} disabled={disabled} placeholder="Write in your own words…" onChange={event => update({ [key]: event.target.value })} />
      </section>)}
    </div>
    <p className="conclusion-footnote"><FileText /> Stored with this investigation and included in backup and restore.</p>
  </div>
}
