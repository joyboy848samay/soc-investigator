import { useState } from 'react'
import { useStore } from 'zustand'
import { LayoutTemplate, Pencil, Plus, Trash2, X } from 'lucide-react'
import { EventTypeInput } from './EventTypeInput'
import { workspace } from '../app/bootstrap'
import { Button, Dialog, IconButton, Message, SearchField } from '../components/ui'
import {
  dataTypes, semanticRoles, type FieldSnapshot, type InvestigationNode, type NodeTemplate, type PropertyDefinition,
} from '../domain/model'
import { templateFields } from '../domain/nodeFactory'
import { validateNodeTemplate, validatePropertyDefinition } from '../domain/validation'

type Structure = NodeTemplate | PropertyDefinition
type FormState = { item: Structure; action: 'create' | 'update' | 'delete' }

function metadata() {
  const now = Date.now()
  return { id: crypto.randomUUID(), name: '', createdAt: now, updatedAt: now }
}

function newTemplate(source?: InvestigationNode): NodeTemplate {
  return {
    ...metadata(), description: '', eventType: source?.eventType ?? null,
    fields: source ? templateFields(source) : [],
  }
}

type Field = Pick<FieldSnapshot, 'name' | 'dataType' | 'semanticRole'>

function FieldInputs({ field, update, focus }: { field: Field; focus?: boolean; update: (value: Field) => void }) {
  const { name, dataType, semanticRole } = field
  return <div className="field-inputs">
    <label>Field name<input data-focus={focus ? '' : undefined} autoFocus={focus} placeholder="Field name" required value={name} onChange={e => update({ name: e.target.value, dataType, semanticRole })} /></label>
    <label>Data type<select value={dataType} onChange={e => {
      const type = e.target.value as Field['dataType']
      const role = type === 'evidenceRef' ? 'evidence' : semanticRole === 'evidence' ? 'attribute' : semanticRole
      update({ name, dataType: type, semanticRole: role })
    }}>{dataTypes.filter(t => t !== 'evidenceRef' || dataType === 'evidenceRef').map(type => <option key={type}>{type}</option>)}</select></label>
    <label>Role<select value={semanticRole} onChange={e =>
      update({ name, dataType, semanticRole: e.target.value as Field['semanticRole'] })}>
      {semanticRoles.filter(r => r !== 'evidence' || semanticRole === 'evidence').map(role => <option key={role}>{role}</option>)}
    </select></label>
  </div>
}

function LibraryDialog({ initial, close }: { initial: FormState; close: () => void }) {
  const { definitions, phase, error } = useStore(workspace.store)
  const [item, set] = useState(initial.item)
  const [newField, setNewField] = useState<number>()
  const [validation, warn] = useState('')
  const { action } = initial
  const removing = action === 'delete'
  const busy = phase === 'saving'
  const title = (removing ? 'Delete ' : action === 'create' ? 'New ' : 'Edit ') + ('fields' in item ? 'template' : 'property')
  function cancel() {
    workspace.dismissError()
    close()
  }
  return <Dialog title={title} busy={busy} cancel={cancel}>
    <form onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      warn('')
      try {
        if ('fields' in item) validateNodeTemplate(item)
        else validatePropertyDefinition(item)
      } catch {
        warn('Enter a name for each field. Observations require text or longText. Evidence requires evidenceRef.')
        return
      }
      const saved = 'fields' in item ? await workspace.template(item, action) : await workspace.definition(item, action)
      if (saved) close()
    }}>
      {removing ? <p className="confirmation">Delete “{item.name}”? Existing event snapshots will be preserved.</p>
        : <fieldset disabled={busy}>
          {'fields' in item ? <>
            <label>Template name<input data-focus required value={item.name} onChange={e => set({ ...item, name: e.target.value })} /></label>
            <EventTypeInput value={item.eventType ?? ''} load={workspace.eventTypes} change={text => set({ ...item, eventType: text || null })}/>
            <label>Description<textarea value={item.description} onChange={e => set({ ...item, description: e.target.value })} /></label>
            <div className="library-row">
              <select aria-label="Add a library field" value="" onChange={e => {
                const def = definitions.find(record => record.id === e.target.value)
                if (!def) return
                const { id, name, dataType, semanticRole } = def
                set({ ...item, fields: [...item.fields, { definitionId: id, name, dataType, semanticRole }] })
              }}>
                <option value="" disabled>Library field…</option>
                {definitions.filter(d => d.dataType !== 'evidenceRef').map(def => <option key={def.id} value={def.id}>{def.name}</option>)}
              </select>
              <Button onClick={() => {
                setNewField(item.fields.length)
                set({ ...item, fields: [...item.fields, { definitionId: null, name: '', dataType: 'text', semanticRole: 'attribute' }] })
              }}><Plus />Custom field</Button>
            </div>
            {item.fields.map((field, index) => <div key={index} className="library-row">
              <FieldInputs focus={newField === index} field={field} update={value => set({
                ...item, fields: item.fields.with(index, { ...field, ...value }),
              })} />
              <IconButton label="Remove field" icon={X} onClick={() =>
                set({ ...item, fields: item.fields.filter((_, i) => index !== i) })} />
            </div>)}
          </> : <FieldInputs focus field={item} update={value => set({ ...item, ...value })} />}
        </fieldset>}
      {(validation || error) && <p role="alert">{validation || error}</p>}
      <footer>
        <Button data-focus={removing ? '' : undefined} disabled={busy} onClick={cancel}>Cancel</Button>
        <Button primary type="submit" disabled={busy}>{busy ? 'Saving…' : removing ? 'Delete' : 'Save'}</Button>
      </footer>
    </form>
  </Dialog>
}

export function SaveTemplate({ source, close }: { source: InvestigationNode; close: () => void }) {
  return <LibraryDialog initial={{ item: newTemplate(source), action: 'create' }} close={close} />
}

export function Library({ templates }: { templates: boolean }) {
  const records = useStore(workspace.store, state => templates ? state.templates : state.definitions)
  const [query, search] = useState('')
  const [form, edit] = useState<FormState>()
  const matches = records.filter(item => {
    const values = 'fields' in item ? [item.name, item.description, item.eventType, ...item.fields.map(field => field.name)]
      : [item.name, item.dataType, item.semanticRole]
    return values.some(value => value?.toLowerCase().includes(query.trim().toLowerCase()))
  })
  function actions(item: Structure) {
    return <div className="flex">
      <IconButton label={'Edit ' + item.name} icon={Pencil} onClick={() => edit({ item, action: 'update' })} />
      <IconButton label={'Delete ' + item.name} icon={Trash2} onClick={() => edit({ item, action: 'delete' })} />
    </div>
  }
  const noun = templates ? 'template' : 'property'
  return <div className="page"><div className="page-inner">
    <header className="page-head">
      <div><h1>{templates ? 'Node templates' : 'Property library'}</h1>
        <p>{templates ? 'Reusable structures for investigation events.' : 'Create and manage reusable property definitions.'}</p>
      </div>
      <Button primary onClick={() => edit({ action: 'create', item: templates ? newTemplate()
        : { ...metadata(), dataType: 'text', semanticRole: 'attribute' } })}><Plus />New {noun}</Button>
    </header>
    <SearchField value={query} change={search} label={templates ? 'Search templates' : 'Search properties'} />
    {!matches.length ? <Message icon={LayoutTemplate} title={query ? 'No matches' : 'Your library is empty'} />
      : templates ? <div className="cards">{matches.map(item => 'fields' in item && <article key={item.id} className="note">
        <div className="library-row"><span className="tile"><LayoutTemplate /></span><h3>{item.name}</h3>{actions(item)}</div>
        <p>{item.eventType}</p><p>{item.description}</p>
        <ul>{item.fields.map((field, index) => <li key={index}>{field.name} · {field.dataType} · {field.semanticRole}</li>)}</ul>
      </article>)}</div> : <table className="definitions">
        <thead><tr><th>Property name</th><th>Data type</th><th>Role</th><th>Actions</th></tr></thead>
        <tbody>{matches.map(item => 'dataType' in item && <tr key={item.id}>
          <td>{item.name}</td><td>{item.dataType}</td><td>{item.semanticRole}</td><td>{actions(item)}</td>
        </tr>)}</tbody>
      </table>}
    {form && <LibraryDialog initial={form} close={() => edit(undefined)} />}
  </div></div>
}
