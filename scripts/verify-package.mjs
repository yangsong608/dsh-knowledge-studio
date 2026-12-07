import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import * as React from 'react'
const root = new URL('../', import.meta.url)
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
const entry = await import(new URL(pkg.main, root).href)
assert.equal(typeof entry.apply, 'function')
assert.equal(entry.VERSION, pkg.version)
assert.deepEqual(entry.inject, ['webServer', 'tools'])
assert.equal(pkg.exports['.'], './' + pkg.main)
let loaded
vm.runInNewContext(await readFile(new URL(pkg.exports['./client'],root),'utf8'),{window:{__ModuleLoader__:{load(row){loaded=row}}}})
assert.equal(loaded.id,pkg.name)
const client=loaded.factory(id=>{assert.equal(id,'react');return React})
assert.equal(typeof client.apply, 'function')
assert.deepEqual(Array.from(client.inject), ['slots'])
assert.equal(pkg.dsh.client.platform, 'web')
const registrations=[]
client.apply({ slots: { inject(name, fn) { fn() }, register(options, render) { registrations.push({options,render}) } } })
assert.equal(registrations.length,2)
assert.equal(registrations[0].render().props.src, '/kb-app')
console.log('Built package entry, exports, version and host requirements verified.')
