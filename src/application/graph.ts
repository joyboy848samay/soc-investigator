import { createStore } from 'zustand/vanilla'
import { createNode } from '../domain/nodeFactory'
import type {
  EvidenceReference, InvestigationDocuments, InvestigationNode, MissingTelemetryMarker, MitreMapping, NodeTemplate, Position, PropertyInstance, Relationship, Viewport, StandaloneIndicator,
} from '../domain/model'
import {
  requireValid, validateAttachment, validateChecklist, validateConclusion, validateDocuments, validateEvidenceReference, validateNode, validatePresentation, validateRelationship, validateViewport, validateStandaloneIndicator, validateMissingTelemetryMarker, validateMitreMapping, ValidationError,
} from '../domain/validation'
import { RevisionConflictError, type CaseSnapshot, type Change, type GraphPatch, type InvestigationRepositories } from './ports'

interface Feedback {
  pending: boolean
  replaying: boolean
  undo: boolean
  redo: boolean
  error?: string
  conflict?: boolean
  invalid: string[]
}

type Entry = { patch: GraphPatch; group?: string; history?: 'undo' | 'redo' }

function apply<T extends { id: string }>(records: T[], changes?: Change<T>[]) {
  if (!changes?.length) return records
  const updated = new Map(records.map(record => [record.id, record]))
  for (const { before, after } of changes) {
    if (after) updated.set(after.id, after)
    else if (before) updated.delete(before.id)
  }
  return [...updated.values()]
}

function project(snapshot: CaseSnapshot, patch: GraphPatch): CaseSnapshot {
  return {
    case: patch.standaloneIndicators ? { ...snapshot.case, standaloneIndicators: patch.standaloneIndicators.after } : snapshot.case,
    ...(patch.missingTelemetryMarkers ? { missingTelemetryMarkers: patch.missingTelemetryMarkers.after } : {}),
    ...(patch.mitreMappings ? { mitreMappings: patch.mitreMappings.after } : {}),
    attachments: apply(snapshot.attachments, patch.attachments),
    nodes: apply(snapshot.nodes, patch.nodes),
    relationships: apply(snapshot.relationships, patch.relationships),
    evidenceReferences: apply(snapshot.evidenceReferences, patch.evidenceReferences),
    presentation: patch.presentation?.after ?? snapshot.presentation,
    conclusion: patch.conclusion?.after ?? snapshot.conclusion,
    checklist: patch.checklist?.after ?? snapshot.checklist,
    documents: patch.documents?.after ?? snapshot.documents,
  }
}

function reverse<T>(changes?: Change<T>[]) {
  return changes?.map(({ before, after }) => ({ before: after, after: before }))
}

function inverse(patch: GraphPatch): GraphPatch {
  return {
    attachments: reverse(patch.attachments), contents: patch.contents,
    nodes: reverse(patch.nodes), relationships: reverse(patch.relationships),
    evidenceReferences: reverse(patch.evidenceReferences),
    presentation: patch.presentation && { before: patch.presentation.after, after: patch.presentation.before },
    conclusion: patch.conclusion && { before: patch.conclusion.after, after: patch.conclusion.before },
    checklist: patch.checklist && { before: patch.checklist.after, after: patch.checklist.before },
    documents: patch.documents && { before: patch.documents.after, after: patch.documents.before },
    standaloneIndicators: patch.standaloneIndicators && { before: patch.standaloneIndicators.after, after: patch.standaloneIndicators.before },
    missingTelemetryMarkers: patch.missingTelemetryMarkers && { before: patch.missingTelemetryMarkers.after, after: patch.missingTelemetryMarkers.before },
    mitreMappings: patch.mitreMappings && { before: patch.mitreMappings.after, after: patch.mitreMappings.before },
  }
}

function cleanPresentation(snapshot: CaseSnapshot) {
  const nodeMap = new Map(snapshot.nodes.map(node => [node.id, node]))
  return { ...snapshot.presentation,
    timelineNodeIds: snapshot.presentation.timelineNodeIds.filter(id => nodeMap.has(id)),
    eventDetails: snapshot.presentation.eventDetails.flatMap(item => {
      const node = nodeMap.get(item.nodeId)
      if (!node) return []
      const ids = new Set(node.properties.map(property => property.id))
      return [{ ...item, propertyIds: item.propertyIds.filter(id => ids.has(id)), observationIds: item.observationIds.filter(id => ids.has(id)) }]
    }),
  }
}

export function createGraph(
  repo: InvestigationRepositories,
  initial: CaseSnapshot,
  publish: (data: CaseSnapshot, status: 'saving' | 'saved' | 'failed' | 'draft') => void,
  enabled: (specialPage?: boolean | 'conclusion' | 'analysis' | 'ioc') => boolean = () => true,
) {
  const feedback = createStore<Feedback>(() => ({ pending: false, replaying: false, undo: false, redo: false, invalid: [] }))
  const caseId = initial.case.id
  let working = initial
  let revision = initial.case.revision
  const undo: GraphPatch[] = []
  const redo: GraphPatch[] = []
  const queue: Entry[] = []
  let viewport: Viewport | undefined
  let writing = false
  let disposed = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function report() {
    if (disposed) return
    const pending = !!(queue.length || viewport)
    const { error, invalid } = feedback.getState()
    feedback.setState({ pending, replaying: !!queue[0]?.history, undo: !!undo.length, redo: !!redo.length && !queue.some(entry => !entry.history) })
    publish(working, error ? 'failed' : invalid.length ? 'draft' : pending ? 'saving' : 'saved')
  }

  let inFlight: Promise<void> | undefined
  function drain() {
    if (!writing) inFlight = persist()
    return inFlight
  }

  async function persist() {
    if (writing || disposed || timer || feedback.getState().error) return
    writing = true
    try {
      while (!disposed && !timer && (queue.length || viewport)) {
        const entry = queue[0]
        if (entry) {
          // Capture deleted bytes before committing so replay can restore the exact file.
          for (const { before, after } of entry.patch.attachments ?? []) {
            if (before && !after) {
              const contents = entry.patch.contents ??= {}
              contents[before.id] ??= await repo.readAttachment(caseId, before.id)
            }
          }
          const saved = await repo.commitGraph(caseId, revision, entry.patch, !!entry.history)
          if (disposed) return
          revision = saved.revision
          if (entry.history === 'undo') redo.push(undo.pop()!)
          else if (entry.history === 'redo') undo.push(redo.pop()!)
          else if (!entry.patch.documents) {
            undo.push(entry.patch)
            if (undo.length > 50) undo.shift()
            redo.length = 0
          }
          queue.shift()
          if (entry.history) working = project(working, entry.patch)
          working = { ...working, case: { ...saved, viewport: working.case.viewport } }
        } else if (viewport) {
          const target = viewport
          await repo.cases.updateViewport(caseId, target)
          if (viewport === target) viewport = undefined
        }
        report()
      }
    } catch (error) {
      if (disposed) return
      const conflict = error instanceof RevisionConflictError
      feedback.setState({ conflict, error: conflict
        ? 'This case changed. Copy your drafts, then reload to review the latest version.'
        : 'Save failed. Your changes are still here. Check local storage and retry.' })
      report()
    } finally {
      writing = false
    }
  }

  function schedule(delay = false) {
    clearTimeout(timer)
    timer = delay ? setTimeout(() => {
      timer = undefined
      void drain()
    }, 400) : undefined
    report()
    void drain()
  }

  function enqueue(patch: GraphPatch, group?: string, pageOverride?: 'analysis') {
    const specialPage = pageOverride ?? (patch.conclusion ? 'conclusion' : patch.documents ? 'analysis' : patch.standaloneIndicators ? 'ioc' : !!patch.attachments && !patch.nodes)
    if (disposed || !enabled(specialPage) || queue[0]?.history || feedback.getState().error) return false
    const last = queue.at(-1)
    // Only adjacent typing edits on the same node may share a history entry.
    if (group && last?.group === group && (!writing || queue.length > 1)) {
      last.patch.nodes![0].after = patch.nodes![0].after
    } else {
      queue.push({ patch, group })
    }
    working = project(working, patch)
    schedule(!!group)
    return true
  }

  function history(direction: 'undo' | 'redo') {
    if (disposed || !enabled(true) || feedback.getState().invalid.length || queue.length || viewport) return
    const patch = (direction === 'undo' ? undo : redo).at(-1)
    if (!patch) return
    queue.push({ patch: direction === 'undo' ? inverse(patch) : patch, history: direction })
    schedule()
  }

  function node(id: string) {
    const record = working.nodes.find(item => item.id === id)
    requireValid(record, 'Event no longer exists')
    return record
  }

  function edit(id: string, changes: Partial<Pick<InvestigationNode,
    'title' | 'eventType' | 'eventTime' | 'occurrenceCount' | 'lastOccurrenceTime' | 'significant' | 'properties' | 'position'>>) {
    const before = node(id)
    const after = validateNode({ ...before, ...changes,
      ...(changes.occurrenceCount === 1 ? { lastOccurrenceTime: null } : {}), updatedAt: Date.now(),
    }, before)
    for (const property of after.properties) {
      if (property.dataType === 'evidenceRef' && property.value !== null) {
        requireValid(working.evidenceReferences.some(item => item.id === property.value), 'Unknown evidence')
      }
    }
    return { before, after }
  }

  function update(id: string, changes: Parameters<typeof edit>[1], field?: string) {
    return enqueue({ nodes: [edit(id, changes)] }, field && id + ':' + field)
  }

  function property(id: string, item: PropertyInstance, typing = false) {
    const fields = node(id).properties
    const properties = fields.some(field => field.id === item.id)
      ? fields.map(field => field.id === item.id ? item : field) : [...fields, item]
    const nodeChange = edit(id, { properties })
    const presentation = cleanPresentation({ ...working, nodes: working.nodes.map(item => item.id === id ? nodeChange.after : item) })
    const patch: GraphPatch = { nodes: [nodeChange] }
    if (JSON.stringify(presentation) !== JSON.stringify(working.presentation)) patch.presentation = { before: working.presentation, after: presentation }
    return enqueue(patch, typing ? item.id : undefined)
  }

  function standaloneIndicator(item: Omit<StandaloneIndicator, 'caseId' | 'id' | 'createdAt' | 'updatedAt' | 'revision'> & Partial<Pick<StandaloneIndicator, 'id' | 'createdAt' | 'updatedAt' | 'revision'>>, original?: StandaloneIndicator) {
    const now = Date.now()
    const before = original ? (working.case.standaloneIndicators ?? []).find(value => value.id === original.id) : undefined
    requireValid(!original || before?.revision === original.revision, 'Standalone indicator changed elsewhere')
    const after: StandaloneIndicator = { ...item, id: before?.id ?? (item.id || crypto.randomUUID()), caseId, createdAt: before?.createdAt ?? item.createdAt ?? now, updatedAt: now, revision: before ? before.revision + 1 : item.revision ?? 0 }
    validateStandaloneIndicator(after)
    const current = working.case.standaloneIndicators ?? []
    return enqueue({ standaloneIndicators: { before: current, after: before ? current.map(value => value.id === after.id ? after : value) : [...current, after] } })
  }

  function removeStandaloneIndicator(id: string, original?: StandaloneIndicator) {
    const current = working.case.standaloneIndicators ?? []
    const before = current.find(value => value.id === id)
    requireValid(before && (!original || before.revision === original.revision), 'Standalone indicator changed elsewhere')
    return enqueue({ standaloneIndicators: { before: current, after: current.filter(value => value.id !== id) } })
  }

  function missingTelemetryMarker(item: Omit<MissingTelemetryMarker, 'caseId' | 'id' | 'createdAt' | 'updatedAt' | 'revision'> & Partial<Pick<MissingTelemetryMarker, 'id' | 'createdAt' | 'updatedAt' | 'revision'>>, original?: MissingTelemetryMarker) {
    const now = Date.now()
    const current = working.missingTelemetryMarkers ?? working.case.missingTelemetryMarkers ?? []
    const before = original ? current.find(value => value.id === original.id) : undefined
    requireValid(!original || before?.revision === original.revision, 'Missing telemetry marker changed elsewhere')
    const after: MissingTelemetryMarker = { ...item, id: before?.id ?? item.id ?? crypto.randomUUID(), caseId, createdAt: before?.createdAt ?? item.createdAt ?? now, updatedAt: now, revision: before ? before.revision + 1 : item.revision ?? 0 }
    validateMissingTelemetryMarker(after)
    return enqueue({ missingTelemetryMarkers: { before: current, after: before ? current.map(value => value.id === after.id ? after : value) : [...current, after] } })
  }

  function removeMissingTelemetryMarker(id: string, original?: MissingTelemetryMarker) {
    const current = working.missingTelemetryMarkers ?? working.case.missingTelemetryMarkers ?? []
    const before = current.find(value => value.id === id)
    requireValid(before && (!original || before.id === original.id), 'Missing telemetry marker changed elsewhere')
    const incident = working.relationships.filter(item => item.sourceNodeId === id || item.targetNodeId === id)
    return enqueue({ missingTelemetryMarkers: { before: current, after: current.filter(value => value.id !== id) }, relationships: incident.map(item => ({ before: item })) })
  }

  function mitreMapping(item: Omit<MitreMapping, 'caseId' | 'id' | 'createdAt' | 'updatedAt' | 'revision'> & Partial<Pick<MitreMapping, 'id' | 'createdAt' | 'updatedAt' | 'revision'>>, original?: MitreMapping) {
    const now = Date.now()
    const current = working.mitreMappings ?? working.case.mitreMappings ?? []
    const before = original ? current.find(value => value.id === original.id) : undefined
    requireValid(!original || before?.revision === original.revision, 'MITRE mapping changed elsewhere')
    requireValid(working.nodes.some(node => node.id === item.eventId), 'Event does not exist in this case')
    requireValid(!current.some(value => value.eventId === item.eventId && value.tacticId === item.tacticId && value.techniqueId === item.techniqueId && value.id !== before?.id), 'This MITRE mapping already exists')
    const after: MitreMapping = { ...item, id: before?.id ?? item.id ?? crypto.randomUUID(), caseId, createdAt: before?.createdAt ?? item.createdAt ?? now, updatedAt: now, revision: before ? before.revision + 1 : item.revision ?? 0 }
    validateMitreMapping(after)
    return enqueue({ mitreMappings: { before: current, after: before ? current.map(value => value.id === after.id ? after : value) : [...current, after] } })
  }

  function removeMitreMapping(id: string, original?: MitreMapping) {
    const current = working.mitreMappings ?? working.case.mitreMappings ?? []
    const before = current.find(value => value.id === id)
    requireValid(before && (!original || before.revision === original.revision), 'MITRE mapping changed elsewhere')
    return enqueue({ mitreMappings: { before: current, after: current.filter(value => value.id !== id) } })
  }

  function presentation(selection: typeof working.presentation) {
    validatePresentation(selection, working.nodes)
    return enqueue({ presentation: { before: working.presentation, after: selection } })
  }

  function conclusion(value: typeof working.conclusion) {
    validateConclusion(value)
    return enqueue({ conclusion: { before: working.conclusion, after: value } })
  }

  function checklist(tasks: typeof working.checklist) {
    validateChecklist(tasks)
    return enqueue({ checklist: { before: working.checklist, after: tasks } })
  }

  function documents(value: InvestigationDocuments) {
    validateDocuments(value)
    return enqueue({ documents: { before: working.documents, after: value } })
  }

  function relationship(sourceNodeId: string, targetNodeId: string): Relationship {
    const now = Date.now()
    const edge = {
      id: crypto.randomUUID(), caseId, sourceNodeId, targetNodeId, kind: 'association' as const,
      label: null, createdAt: now, updatedAt: now,
    }
    validateRelationship(edge)
    requireValid(!working.relationships.some(item =>
      item.sourceNodeId === sourceNodeId && item.targetNodeId === targetNodeId), 'These events are already connected in this direction')
    return edge
  }

  function add(position: Position, parentId?: string, template?: NodeTemplate,
    copy?: { kind: 'duplicate' | 'copyStructure'; source: InvestigationNode }) {
    const parent = parentId ? node(parentId) : undefined
    const place = parent ? { x: parent.position.x, y: parent.position.y + 240 } : { ...position }
    const row = working.nodes.filter(item => Math.abs(item.position.y - place.y) < 210)
      .sort((a, b) => a.position.x - b.position.x)
    for (const item of row) {
      if (Math.abs(item.position.x - place.x) < 330) place.x = item.position.x + 350
    }
    const created = createNode(caseId, place, copy ?? (template
      ? { kind: 'template', title: template.name, template }
      : { kind: 'manual', title: 'Untitled event' }), Date.now(), () => crypto.randomUUID())
    const accepted = enqueue({
      nodes: [{ after: created }],
      relationships: parent ? [{ after: relationship(parent.id, created.id) }] : [],
    })
    return accepted ? created : undefined
  }

  function remove(id: string) {
    const incident = working.relationships.filter(item => item.sourceNodeId === id || item.targetNodeId === id)
    const before = node(id)
    const presentation = cleanPresentation({ ...working, nodes: working.nodes.filter(item => item.id !== id) })
    const mappings = working.mitreMappings ?? working.case.mitreMappings ?? []
    return enqueue({ nodes: [{ before }], attachments: working.attachments.filter(a => a.nodeId === id).map(before => ({ before })), relationships: incident.map(before => ({ before })),
      ...(mappings.some(item => item.eventId === id) ? { mitreMappings: { before: mappings, after: mappings.filter(item => item.eventId !== id) } } : {}),
      ...(JSON.stringify(presentation) !== JSON.stringify(working.presentation) ? { presentation: { before: working.presentation, after: presentation } } : {}) })
  }

  function evidence(id: string, details: Pick<EvidenceReference, 'kind' | 'locator' | 'label' | 'description'>, original?: EvidenceReference) {
    const before = working.evidenceReferences.find(item => item.id === original?.id)
    requireValid(!original || before === original, 'Reference changed')
    const now = Date.now()
    const after = { ...details, id: before?.id ?? crypto.randomUUID(), caseId, createdAt: before?.createdAt ?? now, updatedAt: now }
    validateEvidenceReference(after)
    const patch: GraphPatch = { evidenceReferences: [{ before, after }] }
    if (!before) {
      const current = node(id)
      const link: PropertyInstance = {
        id: crypto.randomUUID(), name: 'Evidence', dataType: 'evidenceRef', definitionId: null,
        semanticRole: 'evidence', value: after.id, ioc: null,
      }
      patch.nodes = [{ before: current, after: validateNode({
        ...current, updatedAt: now, properties: [...current.properties, link],
      }) }]
    }
    return enqueue(patch)
  }

  return {
    readAttachment: (id: string) => repo.readAttachment(caseId, id),
    eventTypes: repo.eventTypes,
    attach(nodeId: string | null, file: File, returnId = false, page?: 'analysis') {
      if (nodeId) node(nodeId)
      const now = Date.now()
      const after = { id: crypto.randomUUID(), caseId, nodeId, filename: file.name || 'Screenshot', description: '',
        mediaType: file.type, size: file.size, createdAt: now, updatedAt: now }
      validateAttachment(after)
      return enqueue({ attachments: [{ after }], contents: { [after.id]: file } }, undefined, page) ? (returnId ? after.id : true) : false
    },
    changeAttachment(id: string, description?: string) {
      const before = working.attachments.find(a => a.id === id)
      requireValid(before, 'Attachment no longer exists')
      const after = description === undefined ? undefined : { ...before, description, updatedAt: Date.now() }
      return enqueue({ attachments: [{ before, after }] })
    },
    feedback, update, remove, property, standaloneIndicator, removeStandaloneIndicator, missingTelemetryMarker, removeMissingTelemetryMarker, mitreMapping, removeMitreMapping, presentation, conclusion, checklist, documents, evidence, history, node,
    add(position: Position, parentId?: string, template?: NodeTemplate) {
      return add(position, parentId, template)
    },
    copy(id: string, kind: 'duplicate' | 'copyStructure') {
      const source = node(id)
      return add({ x: source.position.x + 350, y: source.position.y }, undefined, undefined, { kind, source })
    },
    move(positions: { id: string; position: Position }[]) {
      const moves = positions.filter(({ id, position }) => {
        const old = node(id).position
        return old.x !== position.x || old.y !== position.y
      })
      if (moves.length) enqueue({ nodes: moves.map(({ id, position }) => edit(id, { position })) })
    },
    connect(source: string, target: string) {
      requireValid(working.nodes.some(item => item.id === source) || (working.missingTelemetryMarkers ?? []).some(item => item.id === source), 'Source is not in this case')
      requireValid(working.nodes.some(item => item.id === target) || (working.missingTelemetryMarkers ?? []).some(item => item.id === target), 'Target is not in this case')
      return enqueue({ relationships: [{ after: relationship(source, target) }] })
    },
    changeEdge(id: string, label?: string) {
      const before = working.relationships.find(item => item.id === id)
      requireValid(before, 'Unknown relationship')
      const after = label === undefined ? undefined : { ...before, label: label.trim() || null, updatedAt: Date.now() }
      if (after) validateRelationship(after)
      return enqueue({ relationships: [{ before, after }] })
    },
    deleteEvidence(id: string) {
      const before = working.evidenceReferences.find(item => item.id === id)
      requireValid(before, 'Unknown evidence')
      if (working.nodes.some(item => item.properties.some(field => field.dataType === 'evidenceRef' && field.value === id))) {
        throw new ValidationError('Unlink this reference from every event before deleting it.')
      }
      return enqueue({ evidenceReferences: [{ before }] })
    },
    viewport(value: Viewport) {
      if (disposed || !enabled() || feedback.getState().error) return
      validateViewport(value)
      viewport = value
      working = { ...working, case: { ...working.case, viewport: value } }
      schedule(true)
    },
    invalid(key: string, invalid: boolean) {
      if (disposed || !enabled()) return
      const fields = new Set(feedback.getState().invalid)
      if (fields.has(key) === invalid) return
      if (invalid) fields.add(key)
      else fields.delete(key)
      feedback.setState({ invalid: [...fields] })
      report()
    },
    flush() {
      clearTimeout(timer)
      timer = undefined
      return drain()
    },
    retry() {
      if (disposed || !enabled(true)) return
      if (feedback.getState().conflict) return
      feedback.setState({ error: undefined })
      schedule()
    },
    dispose() {
      disposed = true
      clearTimeout(timer)
    },
  }
}

export type Graph = ReturnType<typeof createGraph>
