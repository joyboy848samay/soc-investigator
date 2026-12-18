import { maxBytes } from '../domain/backup'

export async function readLocalFile(file: File) {
  if (file.size > maxBytes) throw new Error('Backup exceeds 25 MiB.')
  return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
}

export function downloadBackup(json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = 'soc-investigator-' + new Date().toISOString().replaceAll(':', '-') + '.json'
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}

export function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}
