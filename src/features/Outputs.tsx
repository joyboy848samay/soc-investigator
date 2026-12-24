import { useStore } from 'zustand'
import { Attachments } from './Attachments'
import type { Graph } from '../application/graph'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUpRight, Copy, Pencil, Redo2, Search, Trash2, Undo2 } from 'lucide-react'
import { workspace } from '../app/bootstrap'
import type { CaseSnapshot } from '../application/ports'
import type { OutputPage } from '../application/workspace'
import { Button, Dialog, IconButton, Message, SearchField } from '../components/ui'
import { indicatorGroups, outputs } from '../domain/outputs'
import { dataTypes, type InvestigationNode, type StandaloneIndicator } from '../domain/model'
import { validateStandaloneIndicator } from '../domain/validation'
import { eventTimeLabel } from './canvas/fields'

const titles = {
  'IOC collection': ['Indicators of compromise', 'Values explicitly marked or added in this investigation.'],
  Observations: ['Investigation observations', 'Analyst notes in their original event context.'],
  'Significant events': ['Significant events', 'Events explicitly bookmarked during this investigation.'],
  Attachments: ['Attachments', 'Case files and attachments from individual events.'],
  Timeline: ['Timeline', 'Chronological view of investigation activity.'],
}

function Source({ node }: { node: InvestigationNode }) {
  return <button className="source" onClick={() => workspace.focus(node.id)}>
    <ArrowUpRight /><span><strong>{node.title}</strong>
      <small>{node.eventType || 'Event'} · {eventTimeLabel(node)}</small></span>
  </button>
}

function newIndicatorDraft(caseId: string): StandaloneIndicator {
  return { id: '', caseId, dataType: 'ip', value: '', description: '', source: '', createdAt: 0, updatedAt: 0, revision: 0 }
}

function StandaloneIOCDialog({ initial, graph, close, saved }: {
  initial: StandaloneIndicator
  graph: Graph
  close: () => void
  saved: (message: string) => void
}) {
  const feedback = useStore(graph.feedback)
  const [item, setItem] = useState(() => structuredClone(initial))
  const [validation, setValidation] = useState('')
  const busy = feedback.pending && !feedback.error
  const editing = !!initial.id
  const title = editing ? 'Edit standalone IOC' : 'Add standalone IOC'
  const supportedTypes = dataTypes.filter(value => value !== 'query' && value !== 'evidenceRef')

  async function finishSave() {
    await graph.flush()
    const failure = graph.feedback.getState().error
    if (failure) {
      setValidation(failure)
      return false
    }
    saved(editing ? 'Standalone IOC updated' : 'Standalone IOC saved')
    close()
    return true
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setValidation('')
    const next = { ...item, id: item.id || crypto.randomUUID(), value: item.value.trim(), description: item.description.trim(), source: item.source.trim() }
    try { validateStandaloneIndicator(next) }
    catch {
      setValidation('Enter a non-empty indicator value. Spaces alone are not valid.')
      return
    }
    if (!graph.standaloneIndicator(next, editing ? initial : undefined)) {
      setValidation('This indicator could not be saved. Check the case status and try again.')
      return
    }
    await finishSave()
  }

  async function retry() {
    if (busy || !feedback.error) return
    graph.retry()
    await finishSave()
  }

  return <Dialog title={title} busy={busy} cancel={close}>
    <form className="standalone-ioc-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <p className="ioc-form-intro">This indicator belongs to the current investigation. Matching event values appear in the same group while their sources remain separate.</p>
        <div className="ioc-form-grid">
          <label>Data type
            <select value={item.dataType} onChange={event => setItem({ ...item, dataType: event.target.value as StandaloneIndicator['dataType'] })}>
              {supportedTypes.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>Indicator value
            <input data-focus autoComplete="off" aria-invalid={!!validation} value={item.value} onChange={event => { setItem({ ...item, value: event.target.value }); setValidation('') }} placeholder="Enter an indicator value" />
          </label>
        </div>
        <label>Description (optional)
          <textarea rows={3} value={item.description} onChange={event => setItem({ ...item, description: event.target.value })} placeholder="Why this value matters" />
        </label>
        <label>Source (optional)
          <input autoComplete="off" value={item.source} onChange={event => setItem({ ...item, source: event.target.value })} placeholder="Analyst note, report or source system" />
        </label>
      </fieldset>
      {validation && <p className="ioc-form-error" role="alert">{validation}{feedback.error && <Button onClick={retry} disabled={busy}>Retry save</Button>}</p>}
      <footer>
        <Button disabled={busy} onClick={close}>Cancel</Button>
        <Button primary type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save IOC'}</Button>
      </footer>
    </form>
  </Dialog>
}

function DeleteStandaloneIOCDialog({ item, graph, close, deleted }: {
  item: StandaloneIndicator
  graph: Graph
  close: () => void
  deleted: () => void
}) {
  const feedback = useStore(graph.feedback)
  const [error, setError] = useState('')
  const busy = feedback.pending && !feedback.error

  async function remove() {
    setError('')
    if (feedback.error) {
      graph.retry()
      await graph.flush()
      const retryFailure = graph.feedback.getState().error
      if (retryFailure) setError(retryFailure)
      else { deleted(); close() }
      return
    }
    if (!graph.removeStandaloneIndicator(item.id, item)) {
      setError('This indicator could not be removed. Check the case status and try again.')
      return
    }
    await graph.flush()
    const failure = graph.feedback.getState().error
    if (failure) setError(failure)
    else { deleted(); close() }
  }

  return <Dialog title="Delete standalone IOC?" busy={busy} cancel={close}>
    <p className="confirmation">Delete <strong>{item.value}</strong>? This removes only the standalone record. Event markings remain unchanged.</p>
    {(error || feedback.error) && <p role="alert">{error || feedback.error}</p>}
    <footer><Button disabled={busy} onClick={close}>Cancel</Button><Button primary disabled={busy} onClick={remove}>{feedback.error ? 'Retry save' : 'Delete IOC'}</Button></footer>
  </Dialog>
}

export function Outputs({ page, snapshot, graph }: { graph: Graph; page: OutputPage; snapshot: CaseSnapshot }) {
  const feedback = useStore(graph.feedback)
  const { pending } = feedback
  const busy = pending && !feedback.error
  const { nodes, evidenceReferences } = snapshot
  const id = snapshot.case.id
  const { observations, significant, evidence } = useMemo(() =>
    outputs(id, nodes, evidenceReferences), [id, nodes, evidenceReferences])
  const groupedIndicators = useMemo(() => indicatorGroups(id, nodes, snapshot.case.standaloneIndicators ?? []),
    [id, nodes, snapshot.case.standaloneIndicators])
  const [query, search] = useState('')
  const [type, filter] = useState('')
  const [status, setStatus] = useState('')
  const [title, subtitle] = titles[page]
  const [indicatorDraft, setIndicatorDraft] = useState<StandaloneIndicator | null>(null)
  const [deleteIndicator, setDeleteIndicator] = useState<StandaloneIndicator | null>(null)
  const term = query.toLowerCase().trim()
  const visibleIndicators = groupedIndicators.filter(group => {
    if (type && type !== group.dataType) return false
    if (!term) return true
    return [group.value, group.dataType, ...group.events.flatMap(source => [source.node.title, source.node.eventType, source.field.name, source.value]),
      ...group.standalone.flatMap(item => [item.value, item.description, item.source])].some(value => value?.toLowerCase().includes(term))
  })
  function matches(...parts: (string | null)[]) {
    return parts.some(value => value?.toLowerCase().includes(term))
  }
  function sourceMatches(node: InvestigationNode) {
    return matches(node.title, node.eventType, eventTimeLabel(node))
  }
  async function copyValue(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Indicator copied')
    } catch {
      setStatus('Clipboard unavailable. Select the value to copy it manually.')
    }
  }
  const results: ReactNode[] = []
  if (page === 'Observations') {
    for (const { node, field, value } of observations) {
      if (sourceMatches(node) || matches(value, field.name)) results.push(<article key={field.id} className="note">
        <p>{field.name}</p><div className="original">{value}</div><Source node={node} />
      </article>)
    }
  } else if (page === 'Significant events') {
    for (const node of significant) {
      if (sourceMatches(node)) results.push(<article key={node.id} className="note">
        <Source node={node} /><p>{node.properties.length} fields · {node.properties.filter(field => field.ioc).length} marked indicators</p>
      </article>)
    }
  } else if (page !== 'IOC collection' && page !== 'Attachments') {
    for (const { reference, sources } of evidence) {
      if (matches(reference.label, reference.kind, reference.locator, reference.description) || sources.some(sourceMatches)) {
        results.push(<article key={reference.id} className="note">
          <p>{reference.kind}</p><h3>{reference.label}</h3><div className="original">{reference.locator}</div>
          <p>{reference.description}</p>
          {sources.length ? sources.map(node => <Source key={node.id} node={node} />) : <p>Unlinked reference</p>}
        </article>)
      }
    }
  }

  return <div className="page"><div className="page-inner">
    <header className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div>{page === 'IOC collection' && <Button primary onClick={() => setIndicatorDraft(newIndicatorDraft(id))} disabled={pending || !!feedback.error}>Add IOC</Button>}</header>
    {page === 'IOC collection' && <>
      <div className="ioc-overview" role="status"><strong>{groupedIndicators.length} unique {groupedIndicators.length === 1 ? 'indicator' : 'indicators'}</strong><span>Event occurrences and standalone records keep their own source history.</span></div>
      {feedback.error && <p className="ioc-save-error" role="alert">{feedback.error} <Button onClick={() => graph.retry()} disabled={busy}>Retry save</Button></p>}
      <div className="search-row ioc-search-row">
        <SearchField value={query} change={search} label="Search indicators, events and sources" />
        <label className="ioc-type-filter">Type<select value={type} aria-label="Filter indicators by data type" onChange={event => filter(event.target.value)}>
          <option value="">All types</option>
          {[...new Set(groupedIndicators.map(group => group.dataType))].sort().map(value => <option key={value}>{value}</option>)}
        </select></label>
        <div className="ioc-history" aria-label="Indicator history"><Button disabled={pending || !feedback.undo} onClick={() => graph.history('undo')}><Undo2 />Undo</Button><Button disabled={pending || !feedback.redo} onClick={() => graph.history('redo')}><Redo2 />Redo</Button></div>
      </div>
      {visibleIndicators.length ? <div className="ioc-groups">{visibleIndicators.map(group => {
        const eventCount = new Set(group.events.map(source => source.node.id)).size
        return <article className="note ioc-group" key={group.key}>
          <header className="ioc-group-head"><div><p>{group.dataType}</p><h2>{group.value}</h2></div>
            <span className="ioc-counts">{group.events.length} event {group.events.length === 1 ? 'occurrence' : 'occurrences'} · {eventCount} source {eventCount === 1 ? 'event' : 'events'} · {group.standalone.length} standalone {group.standalone.length === 1 ? 'record' : 'records'}</span>
          </header>
          {group.events.map(source => <div className="ioc-origin" key={source.field.id}><Source node={source.node} /><span className="ioc-property">{source.field.name}</span><IconButton icon={Copy} label={'Copy event indicator ' + source.value} onClick={() => void copyValue(source.value)} /></div>)}
          {group.standalone.map(item => <div className="ioc-origin ioc-standalone-origin" key={item.id}>
            <div className="ioc-standalone-copy"><strong>Standalone record</strong><span>{item.description || 'No description added.'}{item.source ? ` · ${item.source}` : ''}</span></div>
            <div className="ioc-record-actions"><IconButton icon={Copy} label={'Copy standalone indicator ' + item.value} onClick={() => void copyValue(item.value)} /><IconButton icon={Pencil} label={'Edit standalone indicator ' + item.value} disabled={pending || !!feedback.error} onClick={() => setIndicatorDraft(item)} /><IconButton icon={Trash2} label={'Delete standalone indicator ' + item.value} disabled={pending || !!feedback.error} onClick={() => setDeleteIndicator(item)} /></div>
          </div>)}
        </article>
      })}</div> : <Message icon={Search} title={term || type ? 'No matching indicators' : 'No indicators yet'}><p>{term || type ? 'Try another value, source or data type.' : 'Add a standalone IOC or mark an event property as an indicator.'}</p></Message>}
      <p className="ioc-operation-status" role="status">{status}</p>
    </>}
    {page === 'Attachments' && <>
      <div className="editor-row">
        <Button disabled={pending || !feedback.undo} onClick={() => graph.history('undo')}>Undo</Button>
        <Button disabled={pending || !feedback.redo} onClick={() => graph.history('redo')}>Redo</Button>
      </div>
      {feedback.error && <p role="alert">{feedback.error} {!feedback.conflict && <Button onClick={() => graph.retry()}>Retry</Button>}</p>}
      <h2>Case attachments</h2><Attachments files={snapshot.attachments} graph={graph} pending={pending} nodeId={null}/>
      {nodes.filter(node => snapshot.attachments.some(f => f.nodeId === node.id)).map(node => <section key={node.id}>
        <Source node={node}/><Attachments files={snapshot.attachments} graph={graph} pending={pending} nodeId={node.id}/>
      </section>)}
      {evidence.length > 0 && <h2>Legacy references</h2>}
    </>}
    {page !== 'IOC collection' && (page !== 'Attachments' || evidence.length > 0) && <div className="search-row">
      <SearchField value={query} change={search} label={page === 'Attachments' ? 'Search legacy references' : 'Search ' + page.toLowerCase()} />
    </div>}
    {page !== 'IOC collection' && (results.length ? results : page !== 'Attachments' && <Message icon={Search} title={term ? 'No matches' : 'No entries yet'} />)}
    {indicatorDraft && <StandaloneIOCDialog initial={indicatorDraft} graph={graph} close={() => setIndicatorDraft(null)} saved={setStatus} />}
    {deleteIndicator && <DeleteStandaloneIOCDialog item={deleteIndicator} graph={graph} close={() => setDeleteIndicator(null)} deleted={() => setStatus('Standalone IOC deleted')} />}
  </div></div>
}
