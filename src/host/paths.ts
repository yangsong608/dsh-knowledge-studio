import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fail } from '../shared/errors.ts'
import { ID } from '../shared/schema.ts'

function resolved(path: string): string {
  if (existsSync(path)) return realpathSync(path)
  const parent = dirname(path)
  if (parent === path) return path
  return resolve(resolved(parent), relative(parent, path))
}
export function within(root: string, target: string): string {
  const realRoot = resolved(resolve(root)), realTarget = resolved(resolve(target))
  const rel = relative(realRoot, realTarget)
  if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) fail('PATH_OUTSIDE_ROOT')
  return realTarget
}
export function safeId(value: unknown): string {
  if (typeof value !== 'string' || !ID.test(value)) fail('INVALID_ID')
  return value
}
