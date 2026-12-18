import { createNode } from '../domain/nodeFactory'
import type { Relationship } from '../domain/model'

export type ScenarioId = 'ssh-bruteforce' | 'phishing' | 'incomplete-telemetry' | 'presentation-window'
export interface ScenarioDefinition { id: ScenarioId; name: string; description: string; nodeCount: number }
export const scenarios: ScenarioDefinition[] = [
  { id: 'ssh-bruteforce', name: 'SSH brute-force investigation', description: 'Repeated failed SSH logins, IOC marking, observations and connected response activity.', nodeCount: 6 },
  { id: 'phishing', name: 'Phishing investigation', description: 'Synthetic email, URL, credential access and response events.', nodeCount: 5 },
  { id: 'incomplete-telemetry', name: 'Incomplete telemetry investigation', description: 'Events with unknown counts and incomplete timestamps for timeline testing.', nodeCount: 5 },
  { id: 'presentation-window', name: 'Presentation window investigation', description: 'A mixed synthetic investigation for selecting timeline events, properties and observations.', nodeCount: 6 },
]

export function buildScenario(id: ScenarioId, caseId: string, now = Date.now()) {
  const titles = id === 'ssh-bruteforce' ? ['SSH failures', 'Source identified', 'Account lockout', 'Firewall block', 'Analyst observation', 'Containment']
    : id === 'phishing' ? ['Suspicious email', 'Link opened', 'Credential page', 'Password reset', 'Investigation note']
      : id === 'presentation-window' ? ['Authentication burst', 'Source address', 'Analyst observation', 'Response action', 'Telemetry gap', 'Review note']
        : ['Partial alert', 'Unknown activity', 'Last-seen endpoint', 'Telemetry gap', 'Analyst note']
  const nodes = titles.map((title, index) => {
    const node = createNode(caseId, { x: (index % 3) * 360, y: Math.floor(index / 3) * 260 }, { kind: 'manual', title }, now + index, () => crypto.randomUUID())
    node.eventType = id === 'ssh-bruteforce' ? 'SSH authentication' : id === 'phishing' ? 'Email security' : id === 'presentation-window' ? 'SOC investigation' : 'Telemetry event'
    node.eventTime = (id === 'incomplete-telemetry' || id === 'presentation-window' && index === 4) && index !== 0 ? { kind: 'unknown' } : { kind: 'exact', utcMs: now + index * 60_000 }
    if (index === 0 && id !== 'incomplete-telemetry') { node.occurrenceCount = id === 'ssh-bruteforce' ? 150 : 1; node.lastOccurrenceTime = id === 'ssh-bruteforce' ? { kind: 'exact', utcMs: now + 330_000 } : null }
    if (id === 'incomplete-telemetry' && index === 1) node.occurrenceCount = null
    if (index === 2) node.significant = true
    const field = (name: string, dataType: 'ip' | 'username' | 'url' | 'text', value: string, semanticRole: 'attribute' | 'entity' | 'observation' = 'attribute') => ({ id: crypto.randomUUID(), definitionId: null, name, dataType, semanticRole, value, ioc: null })
    if (id === 'ssh-bruteforce' || id === 'presentation-window') {
      if (index < 4) node.properties.push(field(index === 1 ? 'Destination IP' : 'Source IP', 'ip', '192.0.2.15'))
      if (index < 3) node.properties.push(field('Username', 'username', 'analyst'))
      if (id === 'presentation-window' ? (index === 2 || index === 5) : index === 4) node.properties.push(field('Observation', 'text', id === 'presentation-window' ? 'Repeated activity requires analyst review.' : 'Repeated failed attempts from an unknown IP address.', 'observation'))
      if (index === 3) node.properties.push(field('Source IP', 'ip', '192.0.2.150'))
    } else if (id === 'phishing') {
      node.properties.push(field('Username', 'username', 'analyst'))
      if (index < 3) node.properties.push(field('URL', 'url', 'https://example.test/login'))
      if (index === 4) node.properties.push(field('Observation', 'text', 'User reported a suspicious credential page.', 'observation'))
    } else if (index === 0) node.properties.push(field('Source IP', 'ip', '192.0.2.44'))
    return node
  })
  const relationships: Relationship[] = nodes.slice(1).map((node, index) => ({ id: crypto.randomUUID(), caseId, sourceNodeId: nodes[index]!.id, targetNodeId: node.id, kind: 'association', label: 'related', createdAt: now, updatedAt: now }))
  return { nodes, relationships }
}
