import { isAbsolute, join, relative, sep } from 'node:path'
import { within } from './paths.ts'
import { fail } from '../shared/errors.ts'
export interface LayoutOptions { kbRoot?: string; projectRoot?: string }
/** Maps logical asset locations to two explicitly authorized, disjoint roots. */
export class Layout {
 readonly dataRoot: string; readonly kbRoot: string; readonly projectRoot: string
 constructor(dataRoot: string, options: LayoutOptions = {}) {
  if (!isAbsolute(dataRoot) || options.kbRoot !== undefined && (typeof options.kbRoot !== 'string' || !isAbsolute(options.kbRoot)) || options.projectRoot !== undefined && (typeof options.projectRoot !== 'string' || !isAbsolute(options.projectRoot))) fail('ABSOLUTE_ROOT_REQUIRED')
  this.dataRoot=within(dataRoot,dataRoot);this.kbRoot=within(options.kbRoot??join(this.dataRoot,'kb'),options.kbRoot??join(this.dataRoot,'kb'));this.projectRoot=within(options.projectRoot??join(this.dataRoot,'projects'),options.projectRoot??join(this.dataRoot,'projects'))
  const inside=(a:string,b:string)=>{const rel=relative(a,b);return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)}
  if(inside(this.kbRoot,this.projectRoot)||inside(this.projectRoot,this.kbRoot))fail('OVERLAPPING_ROOTS')
 }
 path(logical: string): string {
  const [kind,...parts]=logical.split(sep)
  const base=kind==='kb'?this.kbRoot:kind==='projects'?this.projectRoot:undefined
  if(!base)fail('INVALID_LOGICAL_PATH')
  return within(base,join(base,...parts))
 }
 guard(path:string):string { for(const root of [this.kbRoot,this.projectRoot]){try{return within(root,path)}catch{}}return fail('PATH_OUTSIDE_ROOT') }
 logical(path:string):string { for(const [kind,root] of [['kb',this.kbRoot],['projects',this.projectRoot]] as const){try{const full=within(root,path);return join(kind,relative(root,full))}catch{}}return fail('PATH_OUTSIDE_ROOT') }
}
