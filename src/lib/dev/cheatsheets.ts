/** Client-side search over the offline cheat sheets. Pure. */
import type { CheatItem, CheatSheet } from '../../data/cheatsheets.ts'

// ponytail: substring match, no ranking or fuzzy search. Add an index past about 1000 entries.
export interface SheetHit {
  sheet: CheatSheet
  items: CheatItem[]
}

/** Every space-separated word must appear (case-insensitive) in the item or its sheet title and tags. An empty query matches everything. */
export function searchSheets(sheets: CheatSheet[], query: string, sheetId = 'all'): SheetHit[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  const hits: SheetHit[] = []
  for (const sheet of sheets) {
    if (sheetId !== 'all' && sheet.id !== sheetId) continue
    const head = [sheet.title, sheet.titleId ?? '', ...sheet.tags].join(' ')
    const items = sheet.items.filter((it) => {
      const hay = `${head} ${it.code} ${it.en} ${it.id ?? ''}`.toLowerCase()
      return tokens.every((t) => hay.includes(t))
    })
    if (items.length) hits.push({ sheet, items })
  }
  return hits
}
