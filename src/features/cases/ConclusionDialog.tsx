import { useState } from 'react'
import { useStore } from 'zustand'
import type { AnalystConclusion, InvestigationCase } from '../../domain/model'
import { emptyConclusion } from '../../domain/conclusion'
import type { WorkspaceController } from '../../application/workspace'
import { Button, Dialog } from '../../components/ui'
import { ConclusionEditor } from '../Conclusion'

export function ConclusionDialog({ record, controller, close }: { record: InvestigationCase; controller: WorkspaceController; close: () => void }) {
  const { phase, error, conflict } = useStore(controller.store)
  const [conclusion, setConclusion] = useState<AnalystConclusion>(() => record.conclusion ?? emptyConclusion())
  const busy = phase === 'saving'
  const dirty = JSON.stringify(conclusion) !== JSON.stringify(record.conclusion ?? emptyConclusion())

  function cancel() {
    if (dirty && !window.confirm('Discard the unsaved analyst conclusion?')) return
    controller.dismissError()
    close()
  }

  return <Dialog title="Analyst Conclusion" busy={busy} cancel={cancel}>
    <form className="conclusion-dialog-form" onSubmit={async event => {
      event.preventDefault()
      if (busy || conflict) return
      if (await controller.saveConclusion(record, conclusion)) close()
    }}>
      <p>Record the current outcome for <strong>{record.name}</strong>. All fields are optional.</p>
      <ConclusionEditor value={conclusion} change={setConclusion} saveStatus={busy ? 'Saving locally…' : phase === 'saved' ? 'Saved locally' : undefined} disabled={busy || !!conflict} />
      {error && <p role="alert">{error}</p>}
      <footer>
        <Button disabled={busy} onClick={cancel}>Cancel</Button>
        <Button type="submit" primary disabled={busy || conflict}>{busy ? 'Saving…' : 'Save changes'}</Button>
      </footer>
    </form>
  </Dialog>
}
