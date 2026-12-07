import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tokenize} from '../src/host/tokenize.ts'
test('mixed Chinese and Latin phrases preserve searchable Latin terms and following Han bigrams',()=>{
 const tokens=tokenize('验收保留unknown且强制项不得放行，UI设计使用scope属性')
 for(const term of ['unknown','强制','不得','ui','设计','scope','属性'])assert.ok(tokens.includes(term),'missing '+term)
 assert.equal(tokens.includes('unknown且强制项不得放行'),false)
})
