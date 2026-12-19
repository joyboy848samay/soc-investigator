import { useMemo, useState, type FormEvent } from 'react'
import { Copy, Database, Edit3, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useStore } from 'zustand'
import { workspace } from '../app/bootstrap'
import { Button, Dialog, IconButton, Message } from '../components/ui'
import { queryLanguages, type QueryLanguage, type QueryLibraryRecord } from '../domain/model'
import { validateQueryLibraryRecord } from '../domain/validation'
import { newQueryLibraryRecord } from './queryLibraryShared'

const categories = ['Detection', 'Threat hunting', 'Triage', 'Reporting']
export type FormState = { item: QueryLibraryRecord; action: 'create' | 'update' | 'delete' }

function metadata(): Pick<QueryLibraryRecord, 'id' | 'createdAt' | 'updatedAt' | 'revision'> {
  const now = Date.now()
  return { id: crypto.randomUUID(), createdAt: now, updatedAt: now, revision: 0 }
}

function displayLanguage(item: QueryLibraryRecord) {
  return item.query.language === 'Other' ? item.query.customLanguage || 'Other' : item.query.language
}

function copyText(value: string, setNotice: (value: string) => void) {
  navigator.clipboard?.writeText(value).then(() => setNotice('Copied query text')).catch(() => setNotice('Copy unavailable — select the text manually'))
}

export function QueryLibraryDialog({ initial, close, onSaved, dialogTitle }: { initial: FormState; close: () => void; onSaved?: (item: QueryLibraryRecord) => void; dialogTitle?: string }) {
  const { phase, error } = useStore(workspace.store)
  const [item, setItem] = useState(() => structuredClone(initial.item))
  const [validation, setValidation] = useState('')
  const removing = initial.action === 'delete'
  const busy = phase === 'saving'
  const title = dialogTitle ?? (removing ? 'Delete query' : initial.action === 'create' ? 'New query' : 'Edit query')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setValidation('')
    try { validateQueryLibraryRecord(item) }
    catch { setValidation('Enter a name, category, language and non-empty query text. Tags must be unique.') ; return }
    if (await workspace.query(item, initial.action)) { onSaved?.(item); close() }
  }

  return <Dialog title={title} busy={busy} cancel={close}>
    <form className="query-library-dialog" onSubmit={submit}>
      {removing ? <p className="confirmation">Delete “{item.name}”? This removes the global library record but does not change any case-owned Query properties.</p> : <fieldset disabled={busy}>
        <label>Name<input data-focus required value={item.name} onChange={event => setItem({ ...item, name: event.target.value })} /></label>
        <div className="query-form-grid">
          <label>Language<select value={item.query.language} onChange={event => setItem({ ...item, query: { ...item.query, language: event.target.value as QueryLanguage } })}>{queryLanguages.map(language => <option key={language}>{language}</option>)}</select></label>
          <label>Category<select value={item.category} onChange={event => setItem({ ...item, category: event.target.value })}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
        </div>
        {item.query.language === 'Other' && <label>Custom language name<input required value={item.query.customLanguage} onChange={event => setItem({ ...item, query: { ...item.query, customLanguage: event.target.value } })} placeholder="For example, XQL" /></label>}
        <label>Description<textarea rows={3} value={item.description} onChange={event => setItem({ ...item, description: event.target.value })} placeholder="What does this query help investigate?" /></label>
        <label>Tags <small>Separate with commas</small><input value={item.tags.join(', ')} onChange={event => setItem({ ...item, tags: event.target.value.split(',').map(tag => tag.trim()).filter(Boolean) })} placeholder="endpoint, identity" /></label>
        <label>Query text <small>Stored as literal text · never executed</small><textarea className="query-library-textarea" required rows={12} value={item.query.text} onChange={event => setItem({ ...item, query: { ...item.query, text: event.target.value } })} placeholder="Enter a query as literal text" /></label>
      </fieldset>}
      {(validation || error) && <p role="alert">{validation || error}</p>}
      <footer><Button disabled={busy} onClick={close}>Cancel</Button><Button primary type="submit" disabled={busy}>{busy ? 'Saving…' : removing ? 'Delete' : 'Save query'}</Button></footer>
    </form>
  </Dialog>
}

export function QueryLibraryPicker({ records, close, insert }: {
  records: QueryLibraryRecord[]
  close: () => void
  insert: (item: QueryLibraryRecord) => void
}) {
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(records[0]?.id)
  const visible = useMemo(() => records.filter(record => {
    const haystack = [record.name, record.description, record.category, record.query.language, record.query.customLanguage, record.query.text, ...record.tags].join(' ').toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
  }), [records, search])
  const selected = records.find(record => record.id === selectedId)
  return <Dialog title="Insert from Query Library" busy={false} cancel={close}>
    <div className="query-exchange-picker">
      <aside className="query-exchange-list" aria-label="Query Library selection">
        <label className="query-search"><span>⌕</span><input data-focus autoFocus type="search" aria-label="Search Query Library" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, language, text…" /></label>
        <div className="query-list" role="listbox" aria-label="Available library queries">
          {visible.length ? visible.map(record => <button key={record.id} role="option" aria-selected={record.id === selected?.id} className={record.id === selected?.id ? 'query-list-row selected' : 'query-list-row'} onClick={() => setSelectedId(record.id)}><span><strong>{record.name}</strong><em>{displayLanguage(record)}</em></span><small><span>{record.category}</span><span>{record.tags.join(', ') || 'No tags'}</span></small></button>) : <Message icon={Database} title="No matching queries"><p>Try a name, language or value from the query text.</p></Message>}
        </div>
      </aside>
      <section className="query-exchange-preview" aria-label="Query preview">
        {selected ? <><header><div><p className="eyebrow">Selected snapshot</p><h3>{selected.name}</h3><span>{displayLanguage(selected)} · {selected.category}</span></div></header><p>{selected.description || 'No description added.'}</p><pre>{selected.query.text}</pre><div className="query-exchange-tags">{selected.tags.map(tag => <b key={tag}>{tag}</b>)}</div></> : <Message icon={Database} title="Query unavailable"><p>This library record was removed while the picker was open.</p></Message>}
      </section>
    </div>
    <footer className="query-exchange-footer"><span>Insertion creates an independent editable event property.</span><div><Button onClick={close}>Cancel</Button><Button primary disabled={!selected} onClick={() => selected && insert(selected)}>Insert editable snapshot</Button></div></footer>
  </Dialog>
}

export function QueryLibrary() {
  const { queryLibrary: records, phase } = useStore(workspace.store)
  const [selectedId, setSelectedId] = useState<string>()
  const [search, setSearch] = useState('')
  const [language, setLanguage] = useState('All languages')
  const [category, setCategory] = useState('All categories')
  const [tag, setTag] = useState('All tags')
  const [form, setForm] = useState<FormState>()
  const [notice, setNotice] = useState('')
  const selected = records.find(record => record.id === selectedId) ?? records[0]
  const tags = useMemo(() => [...new Set(records.flatMap(record => record.tags))].sort(), [records])
  const visible = useMemo(() => records.filter(record => {
    const haystack = [record.name, record.description, record.category, record.query.language, record.query.customLanguage, record.query.text, ...record.tags].join(' ').toLowerCase()
    return haystack.includes(search.trim().toLowerCase())
      && (language === 'All languages' || displayLanguage(record) === language)
      && (category === 'All categories' || record.category === category)
      && (tag === 'All tags' || record.tags.includes(tag))
  }), [records, search, language, category, tag])

  function reset() { setSearch(''); setLanguage('All languages'); setCategory('All categories'); setTag('All tags') }
  function startNew() { setForm({ item: newQueryLibraryRecord(), action: 'create' }); setNotice('') }
  function duplicate() {
    if (!selected) return
    setForm({ item: { ...structuredClone(selected), ...metadata(), name: `${selected.name} copy`, revision: 0 }, action: 'create' })
  }
  const unavailable = phase === 'saving' || phase === 'exporting'

  return <div className="page query-library-page"><div className="page-inner query-library-inner">
    <header className="page-head query-library-head"><div><p className="eyebrow">Query System · Stage 2</p><h1>Query Library</h1><p>Keep reusable investigation queries close at hand, without tying them to a single case.</p></div><Button primary disabled={unavailable} onClick={startNew}><Plus />New query</Button></header>
    <div className="query-library-layout">
      <aside className="query-collection" aria-label="Query collection">
        <header><div><h2>Query collection</h2><span>{visible.length} of {records.length} queries</span></div><IconButton label="Clear query filters" icon={RotateCcw} onClick={reset} /></header>
        <label className="query-search"><span>⌕</span><input type="search" aria-label="Search Query Library" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, text, tags…" /></label>
        <div className="query-filters"><select aria-label="Filter Query Library by language" value={language} onChange={event => setLanguage(event.target.value)}><option>All languages</option>{queryLanguages.map(value => <option key={value}>{value}</option>)}</select><select aria-label="Filter Query Library by category" value={category} onChange={event => setCategory(event.target.value)}><option>All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select></div>
        <select className="query-tag-filter" aria-label="Filter Query Library by tag" value={tag} onChange={event => setTag(event.target.value)}><option>All tags</option>{tags.map(value => <option key={value}>{value}</option>)}</select>
        <div className="query-list" role="listbox" aria-label="Saved queries">{visible.length ? visible.map(record => <button key={record.id} role="option" aria-selected={record.id === selected?.id} className={record.id === selected?.id ? 'query-list-row selected' : 'query-list-row'} onClick={() => setSelectedId(record.id)}><span><strong>{record.name}</strong><em>{displayLanguage(record)}</em></span><small><span>{record.category}</span><span>{new Date(record.updatedAt).toLocaleDateString()}</span></small></button>) : <Message icon={Database} title={search ? 'No matching queries' : 'Your library is empty'}><p>Try a different search or create a reusable query.</p></Message>}</div>
      </aside>
      <section className="query-detail" aria-label="Selected query details">
        {selected ? <><header className="query-detail-head"><div><p className="eyebrow">Saved query · {selected.category}</p><h2>{selected.name}</h2><p>{displayLanguage(selected)} · Updated {new Date(selected.updatedAt).toLocaleString()}</p></div><div className="query-detail-actions"><Button disabled={unavailable} onClick={() => copyText(selected.query.text, setNotice)}><Copy />Copy query</Button><Button disabled={unavailable} onClick={duplicate}>Duplicate</Button><Button primary disabled={unavailable} onClick={() => setForm({ item: selected, action: 'update' })}><Edit3 />Edit query</Button><IconButton label={'Delete ' + selected.name} icon={Trash2} disabled={unavailable} onClick={() => setForm({ item: selected, action: 'delete' })} /></div></header><div className="query-metadata-read"><div><span>Description</span><p>{selected.description || 'No description added.'}</p></div><div><span>Category</span><p>{selected.category}</p></div><div><span>Tags</span><p>{selected.tags.length ? selected.tags.map(value => <b key={value}>{value}</b>) : 'No tags'}</p></div></div><div className="query-read-panel"><header><div><p className="eyebrow">Query text</p><span>{displayLanguage(selected)}</span></div><Button onClick={() => copyText(selected.query.text, setNotice)}><Copy />Copy text</Button></header><pre>{selected.query.text}</pre><footer><span>Literal snapshot · {selected.query.text.split('\n').length} lines · {selected.query.text.length} characters</span>{notice && <span role="status">{notice}</span>}</footer></div><p className="query-safety"><span>i</span>Library queries are global, case-independent records. They are never executed or sent to an external service.</p></> : <Message icon={Database} title="Start your Query Library"><p>Create a reusable query or select one from the collection.</p><Button primary onClick={startNew}>Create a query</Button></Message>}
      </section>
    </div>
    {form && <QueryLibraryDialog initial={form} close={() => { setForm(undefined); workspace.dismissError() }} />}
  </div></div>
}
