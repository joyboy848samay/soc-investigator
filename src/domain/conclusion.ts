import type { AnalystConclusion } from './model'

export function emptyConclusion(): AnalystConclusion {
  return { verdict: 'Not determined', summary: '', reasoning: '', recommendations: '' }
}

export function formatConclusionText(conclusion: AnalystConclusion) {
  return [
    `Verdict\n${conclusion.verdict}`,
    `Investigation summary\n${conclusion.summary}`,
    `Conclusion and reasoning\n${conclusion.reasoning}`,
    `Recommendations\n${conclusion.recommendations}`,
  ].join('\n\n') + '\n'
}
