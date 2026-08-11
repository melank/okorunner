/** Target menu label width in halfwidth units (CJK counts as 2). */
export const TRAY_SUGGESTION_LABEL_WIDTH = 36

function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0
  // Treat non-ASCII as fullwidth for menu layout stability.
  return code > 0xff ? 2 : 1
}

export function measureMenuTextWidth(text: string): number {
  let width = 0
  for (const char of text) {
    width += charWidth(char)
  }
  return width
}

/** Truncate/pad suggestion text so the tray menu keeps a stable width. */
export function formatFixedMenuLabel(
  text: string,
  width: number = TRAY_SUGGESTION_LABEL_WIDTH,
): string {
  const ellipsis = '…'
  const ellipsisWidth = charWidth(ellipsis)
  let result = ''
  let used = 0

  for (const char of text) {
    const next = charWidth(char)
    if (used + next > width) {
      break
    }
    result += char
    used += next
  }

  if (measureMenuTextWidth(text) > width) {
    while (used + ellipsisWidth > width && result.length > 0) {
      const removed = result.at(-1) ?? ''
      result = result.slice(0, -removed.length)
      used -= charWidth(removed)
    }
    result += ellipsis
    used += ellipsisWidth
  }

  // Ideographic spaces resist NSMenu trailing-space trimming better than ASCII spaces.
  while (used + 2 <= width) {
    result += '　'
    used += 2
  }
  while (used < width) {
    result += '\u00a0'
    used += 1
  }

  return result
}

/** e.g. `夜 | 食器を洗う` */
export function formatSuggestionMenuLine(
  bandLabel: string,
  title: string,
  width: number = TRAY_SUGGESTION_LABEL_WIDTH,
): string {
  const prefix = `${bandLabel} | `
  const titleWidth = Math.max(4, width - measureMenuTextWidth(prefix))
  return `${prefix}${formatFixedMenuLabel(title, titleWidth)}`
}
