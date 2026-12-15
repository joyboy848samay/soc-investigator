let opening

async function openWorkspace() {
  const url = chrome.runtime.getURL('index.html')
  if (chrome.runtime.getContexts) {
    try {
      const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] })
      const workspace = contexts.find(item => item.tabId >= 0)
      if (workspace) {
        await chrome.tabs.update(workspace.tabId, { active: true })
        await chrome.windows.update(workspace.windowId, { focused: true })
        return
      }
    } catch {
      // A tab may close between discovery and focus. The page still enforces ownership.
    }
  }
  await chrome.tabs.create({ url })
}

chrome.action.onClicked.addListener(() => {
  opening ??= openWorkspace().finally(() => { opening = undefined })
  return opening
})
