/** Where the Split view switch (and Ctrl+\) should go. Pure so it can be tested in Node. */
export interface NavTool { id: string; category: string; slug: string }

/**
 * Off -> on: from a tool page, open that tool in the left pane with a second tool beside it.
 * On -> off: go back to the tool that is in the left pane (or home when none).
 */
export function splitTarget(pathname: string, search: string, tools: NavTool[]): string {
  if (pathname === '/split' || pathname.startsWith('/split/')) {
    const a = new URLSearchParams(search).get('a')
    const tool = a ? tools.find((t) => t.id === a) : undefined
    return tool ? `/tools/${tool.category}/${tool.slug}` : '/'
  }
  const m = /^\/tools\/([^/]+)\/([^/]+)\/?$/.exec(pathname)
  if (m) {
    const tool = tools.find((t) => t.category === m[1] && t.slug === m[2])
    if (tool) {
      const other = tool.id === 'text-diff' ? 'json-formatter' : 'text-diff'
      return `/split?a=${encodeURIComponent(tool.id)}&b=${other}`
    }
  }
  return '/split'
}

export function isSplitPath(pathname: string): boolean {
  return pathname === '/split' || pathname.startsWith('/split/')
}
