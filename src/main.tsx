import { workspace } from './app/bootstrap'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

function flushHidden() {
  if (document.hidden) workspace.store.getState().graph?.flush()
}

function guardDrafts(event: BeforeUnloadEvent) {
  const graph = workspace.store.getState().graph
  const state = graph?.feedback.getState()
  if (state?.pending || state?.invalid.length) {
    graph?.flush()
    event.preventDefault()
    event.returnValue = true
  }
}

workspace.start()
document.addEventListener('visibilitychange', flushHidden)
window.addEventListener('beforeunload', guardDrafts)
window.addEventListener('pagehide', workspace.stop)
window.addEventListener('pageshow', workspace.start)
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    document.removeEventListener('visibilitychange', flushHidden)
    window.removeEventListener('beforeunload', guardDrafts)
    window.removeEventListener('pagehide', workspace.stop)
    window.removeEventListener('pageshow', workspace.start)
    void workspace.stop()
  })
}
