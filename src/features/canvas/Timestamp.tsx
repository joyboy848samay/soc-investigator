import { useId, useState } from 'react'
import { parseTimestamp } from '../../domain/time'
import type { EventTime } from '../../domain/model'
import { Button } from '../../components/ui'

function preferredZone() {
  try { return localStorage.getItem('soc-input-timezone') ?? '' } catch { return '' }
}

export function Timestamp({ time, save, dirty }: {
  time: EventTime; save: (time: EventTime) => boolean; dirty: (pending: boolean) => void
}) {
  const [editing, edit] = useState(false)
  const [raw, setRaw] = useState('')
  const [zone, setZone] = useState('')
  const list = useId()
  const display = time.kind === 'unknown' ? 'Unknown' : new Date(time.utcMs).toISOString()
  function finish() { dirty(false); edit(false) }
  if (!editing) return <Button onClick={() => {
    setZone(preferredZone())
    setRaw(time.kind === 'unknown' ? '' : new Date(time.utcMs).toISOString())
    edit(true)
  }}>{display} · Edit time</Button>
  let parsed: ReturnType<typeof parseTimestamp> | undefined
  let message
  try { parsed = parseTimestamp(raw, zone) } catch (e) { message = (e as Error).message }
  return <div className="property">
    <label>Date and time<input autoFocus value={raw} placeholder="YYYY-MM-DD HH:mm:ss.SSS" onChange={e => { setRaw(e.target.value); dirty(true) }} /></label>
    <details><summary>Choose date and time</summary>
      <input type="datetime-local" step="0.001" aria-label="Choose date and time" onChange={e => { setRaw(e.target.value); dirty(true) }}/>
    </details>
    {time.originalText && <small>Recorded input: {time.originalText} ({time.sourceZone})</small>}
    <label>Input timezone<input list={list} value={zone} placeholder="UTC, local or ±HH:mm" onChange={e => { setZone(e.target.value); dirty(true) }} /></label>
    <datalist id={list}><option value="UTC"/><option value="local"/><option value="+05:30"/></datalist>
    <p role="status">{parsed ? new Date(parsed.utcMs).toISOString() : raw && message}</p>
    <Button disabled={!parsed} onClick={() => {
      if (parsed && save(parsed)) {
        if (/^(UTC|local|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$/.test(zone)) {
          try { localStorage.setItem('soc-input-timezone', zone) } catch { /* The timestamp can still be saved. */ }
        }
        finish()
      }
    }}>Apply time</Button>
    <Button onClick={() => { if (save({ kind: 'unknown' })) finish() }}>Set unknown</Button>
    <Button onClick={finish}>Cancel</Button>
  </div>
}
