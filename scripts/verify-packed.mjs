import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const temp=mkdtempSync(join(tmpdir(),'dsh-pack-'))
try {
 const packed=spawnSync('pnpm',['pack','--pack-destination',temp],{encoding:'utf8'});assert.equal(packed.status,0,packed.stderr)
 const file=readdirSync(temp).find(f=>f.endsWith('.tgz'));assert.ok(file)
 const listed=spawnSync('tar',['-tf',join(temp,file)],{encoding:'utf8'});assert.equal(listed.status,0,listed.stderr)
 const files=listed.stdout.trim().split('\n')
 for(const entry of files)assert.match(entry,/^package\/(?:lib\/|docs\/|README\.md$|package\.json$|cordis\.patch\.yml$)/)
 for(const required of ['package/lib/index.js','package/lib/client.js','package/cordis.patch.yml','package/package.json'])assert.ok(files.includes(required),required)
 console.log(JSON.stringify({evidenceKind:'actual-package-tarball',files:files.length,hostEntry:true,clientEntry:true,noBusinessData:true},null,2))
}finally{rmSync(temp,{recursive:true,force:true})}
