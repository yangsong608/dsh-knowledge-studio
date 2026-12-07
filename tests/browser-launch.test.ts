import {test} from 'node:test'
import assert from 'node:assert/strict'
import {launchPreviewBrowser} from '../src/host/browser.ts'
const transient=()=>new Error('dyld: Library not loaded: Chrome Framework; code_sign_clone.123/Google Chrome.app.bundle (no such file)')
test('preview launch retries the observed macOS code-sign clone loader race, at most twice',async()=>{
 let calls=0;const browser={} as any;assert.equal(await launchPreviewBrowser(undefined,async()=>{if(++calls<3)throw transient();return browser}),browser);assert.equal(calls,3)
 calls=0;await assert.rejects(launchPreviewBrowser(undefined,async()=>{calls++;throw transient()}),/Library not loaded/);assert.equal(calls,3)
})
test('preview launch never retries ordinary browser errors or validation failures',async()=>{
 let calls=0;await assert.rejects(launchPreviewBrowser(undefined,async()=>{calls++;throw Error('Executable does not exist')}),/Executable does not exist/);assert.equal(calls,1)
})
