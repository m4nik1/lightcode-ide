export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** Formats a shortcut for this platform: shortcut("N") is ⌘N or Ctrl+N. */
export function shortcut(key: string) {
  return isMac ? `⌘${key}` : `Ctrl+${key}`;
}
