const workspaceLockName = 'soc-investigator:workspace'

export class WorkspaceLockError extends Error {
  readonly reason: 'unavailable' | 'occupied' | 'released'

  constructor(reason: WorkspaceLockError['reason']) {
    super({
      unavailable: 'Web Locks are unavailable in this workspace',
      occupied: 'The writable workspace is already open',
      released: 'The writable workspace has closed',
    }[reason])
    this.reason = reason
  }
}

export interface WorkspaceWrites {
  run<T>(operation: () => Promise<T>): Promise<T>
}

export interface WorkspaceLockManager {
  request?<T>(name: string, options: LockOptions, callback: LockGrantedCallback<T>): Promise<Awaited<T>>
}

export async function withWorkspaceLock<T>(
  runSession: (writes: WorkspaceWrites) => Promise<T>,
  locks: WorkspaceLockManager | undefined = globalThis.navigator?.locks,
): Promise<T> {
  if (!locks?.request) throw new WorkspaceLockError('unavailable')

  let acceptingWrites = false
  const pending = new Set<Promise<unknown>>()
  const writes: WorkspaceWrites = {
    run(operation) {
      if (!acceptingWrites) return Promise.reject(new WorkspaceLockError('released'))
      const writing = operation().finally(() => { pending.delete(writing) })
      pending.add(writing)
      return writing
    },
  }

  try {
    // The Web Lock is held until the callback settles, including admitted writes.
    return await locks.request(workspaceLockName, { mode: 'exclusive', ifAvailable: true }, async lock => {
      if (!lock) throw new WorkspaceLockError('occupied')
      acceptingWrites = true
      try {
        return await runSession(writes)
      } finally {
        acceptingWrites = false
        await Promise.allSettled(pending)
      }
    })
  } finally {
    acceptingWrites = false
  }
}
