import { requireValid } from './validation'

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

export function parseTimestamp(originalText: string, zone: string) {
  let text = originalText.trim()
  const named = /^([a-z]+) (\d{1,2}), (\d{4}) (.+)$/i.exec(text)
  if (named) {
    const month = months.indexOf(named[1]!.slice(0, 3).toLowerCase()) + 1
    const full = ['January','February','March','April','May','June','July','August','September','October','November','December'][month - 1]
    requireValid(full && [full, full.slice(0,3)].some(m => m.toLowerCase() === named[1]!.toLowerCase()), 'Unknown month')
    text = named[3] + '-' + String(month).padStart(2,'0') + '-' + named[2]!.padStart(2,'0') + ' ' + named[4]
  }
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?\s*(Z|UTC|[+-]\d{2}:?\d{2})?$/i.exec(text)
  requireValid(match, 'Use YYYY-MM-DD HH:mm[:ss.SSS] or an English month and day.')
  const iso = match[1] + 'T' + match[2] + ':' + (match[3] ?? '00') + '.' + (match[4] ?? '').padEnd(3,'0')
  const wall = Date.parse(iso + 'Z')
  requireValid(Number.isFinite(wall) && new Date(wall).toISOString() === iso + 'Z', 'Invalid calendar date or time')
  const sourceZone = match[5] || zone
  let utcMs = wall
  if (sourceZone === 'local') {
    const offsets = new Set([-86400000, 0, 86400000].map(delta => new Date(wall + delta).getTimezoneOffset()))
    const candidates = [...offsets].map(offset => wall + offset * 60000)
      .filter(ms => ms - new Date(ms).getTimezoneOffset() * 60000 === wall)
    requireValid(candidates.length === 1, 'Local time is missing or ambiguous. Supply an explicit offset.')
    utcMs = candidates[0]!
  } else if (!/^(Z|UTC)$/i.test(sourceZone)) {
    const offset = /^([+-])(\d{2}):?(\d{2})$/.exec(sourceZone)
    requireValid(offset && Number(offset[2]) < 24 && Number(offset[3]) < 60, 'Choose UTC, local time, or enter an offset such as +05:30.')
    utcMs -= (offset[1] === '-' ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3])) * 60000
  }
  return { kind: 'exact' as const, originalText, utcMs, sourceZone: sourceZone === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : sourceZone }
}
