import { useState } from 'react'
import { useStore } from 'zustand'
import type { InvestigationCase } from '../../domain/model'
import type { WorkspaceController } from '../../application/workspace'
import { Button, Dialog } from '../../components/ui'

export type CaseAction = { kind: 'create' } | { kind: 'edit' | 'delete'; record: InvestigationCase }

interface Props {
  action: CaseAction
  controller: WorkspaceController
  close: () => void
}

export function CaseDialog({ action, controller, close }: Props) {
  const { phase, error, conflict } = useStore(controller.store)
  const record = action.kind === 'create' ? undefined : action.record
  const deleting = action.kind === 'delete'
  const busy = phase === 'saving'
  const [invalid, setInvalid] = useState(false)
  const title = deleting ? 'Delete investigation?' : record ? 'Edit case' : 'New case'
  const submit = deleting ? 'Delete case' : record ? 'Save changes' : 'Create investigation'

  function cancel() {
    controller.dismissError()
    close()
  }

  return <Dialog title={title} busy={busy} cancel={cancel}>
    <form onSubmit={async event => {
      event.preventDefault()
      if (busy || conflict) return
      if (action.kind === 'delete') {
        if (await controller.remove(action.record)) close()
        return
      }
      const form = event.currentTarget
      const data = new FormData(form)
      const name = String(data.get('name')).trim()
      if (!name) {
        setInvalid(true)
        form.querySelector('input')?.focus()
        return
      }
      const saved = await controller.save({
        name, offenseReference: String(data.get('reference')).trim() || null,
        description: String(data.get('description')),
      }, record)
      if (saved) close()
    }}>
      {deleting ? <p className="confirmation">Deleting <strong>{record?.name}</strong> permanently removes
        its nodes, relationships, attachments and legacy references. Save a backup first if needed. This cannot be undone.</p>
        : <fieldset disabled={busy}>
          <label>Case name
            <input name="name" data-focus required defaultValue={record?.name} aria-invalid={invalid}
              onChange={() => setInvalid(false)} />
          </label>
          {invalid && <p role="alert">Enter a case name with at least one non-space character.</p>}
          <label>Offense reference (optional)
            <input name="reference" defaultValue={record?.offenseReference ?? ''} />
          </label>
          <label>Description (optional)
            <textarea name="description" defaultValue={record?.description} />
          </label>
        </fieldset>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <Button data-focus={deleting ? '' : undefined} disabled={busy} onClick={cancel}>Cancel</Button>
        <Button type="submit" primary disabled={busy || conflict}>{busy ? 'Saving…' : submit}</Button>
      </footer>
    </form>
  </Dialog>
}
