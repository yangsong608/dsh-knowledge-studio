import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'

test('Huobao launcher describes references without leaking credentials and injects only at runtime',()=>{
 const dir=mkdtempSync(join(tmpdir(),'studio-huobao-launch-')),path=join(dir,'config.db')
 try{
  const db=new DatabaseSync(path)
  db.exec('CREATE TABLE ai_service_configs (id INTEGER, provider TEXT, service_type TEXT, base_url TEXT, api_key TEXT, settings TEXT, is_active INTEGER)')
  db.prepare('INSERT INTO ai_service_configs VALUES (16,?,?,?,?,?,1)').run('comfyui','video','http://127.0.0.1:8192','fake-test-credential',JSON.stringify({workflow_slug:'e12-timeline'}));db.close()
  const before=readFileSync(path),script=resolve('scripts/start-huobao-h3.mjs'),args=[script,'--db',path]
  const described=execFileSync(process.execPath,[...args,'--describe'],{encoding:'utf8'})
  assert(!described.includes('fake-test-credential'));assert.equal(JSON.parse(described).video.apiKeyEnv,'H3_GATEWAY_TOKEN')
  const result=execFileSync(process.execPath,[...args,'--','--input-type=module','-e','process.stdout.write(process.env.H3_GATEWAY_TOKEN === "fake-test-credential" ? "TOKEN_IN_MEMORY" : "MISSING")'],{encoding:'utf8',env:{...process.env,DSH_BIN:process.execPath}})
  assert.equal(result,'TOKEN_IN_MEMORY');assert.deepEqual(readFileSync(path),before)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
