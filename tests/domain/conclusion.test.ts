import { expect, it } from 'vitest'
import { formatConclusionText } from '../../src/domain/conclusion'

it('formats an incomplete conclusion with stable headings and spacing', () => {
  expect(formatConclusionText({ verdict: 'Not determined', summary: '', reasoning: 'Need more telemetry.', recommendations: '' }))
    .toBe('Verdict\nNot determined\n\nInvestigation summary\n\n\nConclusion and reasoning\nNeed more telemetry.\n\nRecommendations\n\n')
})
