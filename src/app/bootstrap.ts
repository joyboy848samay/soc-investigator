import { createWorkspace } from '../application/workspace'
import { withInvestigationPersistence } from '../persistence/repositories'
import { WorkspaceLockError } from '../platform/workspaceLock'

const lastCaseKey = 'soc-investigator:last-case-id'

export const workspace = createWorkspace(withInvestigationPersistence, {
  read: () => localStorage.getItem(lastCaseKey),
  write(id) {
    if (id) localStorage.setItem(lastCaseKey, id)
    else localStorage.removeItem(lastCaseKey)
  },
}, error => {
  if (error instanceof WorkspaceLockError) {
    return error.reason === 'occupied'
      ? 'The workspace is already open in another tab. Close that tab, then retry here.'
      : 'An exclusive workspace lock is unavailable. Check browser support for Web Locks and retry.'
  }
  return 'Could not access the local workspace. Check browser storage and permissions, then retry.'
})
