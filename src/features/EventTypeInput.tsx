import { useId, useState } from 'react'

const categories = ['Authentication', 'Process Execution', 'Network Activity', 'DNS', 'Web Activity', 'File Activity',
  'Registry Activity', 'Email', 'Cloud Activity', 'Endpoint Security', 'Account Management', 'Persistence', 'Other']

export function EventTypeInput({ value, change, load, commit }: {
  value: string; change: (value: string) => void; load: () => Promise<string[]>; commit?: () => void
}) {
  const list = useId()
  const [custom, setCustom] = useState<string[]>([])
  return <label>Event type<input list={list} placeholder="Choose or type a category" value={value}
    onFocus={() => { void load().then(setCustom).catch(() => setCustom([])) }}
    onChange={e => change(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}/>
    <datalist id={list}>{[...new Set([...categories, ...custom])].map(name => <option key={name} value={name}/>)}</datalist></label>
}
