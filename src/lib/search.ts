/** Every word typed has to appear, in any order. */
export function matches(name: string, search: string): boolean {
  const n = name.toLowerCase()
  return search.toLowerCase().split(/\s+/).filter(Boolean).every((w) => n.includes(w))
}
