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
      : 'This browser cannot lock the workspace safely. Use a supported Brave version and retry.'
  }
  return 'Could not access the local workspace. Check browser storage and permissions, then retry.'
})
