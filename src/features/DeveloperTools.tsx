import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { workspace } from '../app/bootstrap'
import { scenarios, type ScenarioId } from '../devtools/scenarios'
import { Button, Message } from '../components/ui'

export function DeveloperTools() {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function generate(id: ScenarioId) {
    setBusy(true); setStatus('Generating synthetic investigation…')
    try { await workspace.generateScenario(id); setStatus('Generated and opened successfully.') }
    catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }
  return <div className="page"><div className="page-inner"><header className="page-head"><div><h1>Developer Tools</h1><p>Development-only synthetic investigation scenarios.</p></div></header><p role="status">{status}</p><div className="cards">{scenarios.map(scenario => <article className="case-content" key={scenario.id}><h2>{scenario.name}</h2><p className="description">{scenario.description}</p><p className="metadata">Approximately {scenario.nodeCount} nodes</p><Button primary disabled={busy} onClick={() => generate(scenario.id)}><FlaskConical />Generate scenario</Button></article>)}</div>{!status && <Message icon={FlaskConical} title="Synthetic data only" />}</div></div>
}
