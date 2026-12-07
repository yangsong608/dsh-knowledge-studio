export const TOKENIZER_VERSION = 'nfkc-han-bigram-2'
export function tokenize(text: string): string[] {
  const tokens: string[] = []
  for (const part of text.normalize('NFKC').toLowerCase().match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) ?? []) {
    const chars = [...part]
    if (/^\p{Script=Han}+$/u.test(part) && chars.length > 1) {
      for (let i = 0; i < chars.length - 1; i++) tokens.push(chars[i]! + chars[i + 1]!)
    } else tokens.push(part)
  }
  return [...new Set(tokens)]
}
export function containment(a: string, b: string): number | null {
  const first = new Set(tokenize(a)), second = new Set(tokenize(b))
  if (!first.size || !second.size) return null
  return [...first].filter(t => second.has(t)).length / Math.min(first.size, second.size)
}
