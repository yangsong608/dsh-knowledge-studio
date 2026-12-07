import {test} from 'node:test'
import assert from 'node:assert/strict'
import {publicAddress,fetchPublicDocument,extractDocument} from '../src/host/webpage.ts'
test('public URL ingestion rejects local, mapped, reserved addresses and redirect pivots before a request',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.2','169.254.169.254','192.168.1.1','100.64.0.1','::1','::ffff:127.0.0.1','fc00::1','2001:db8::1'])assert.equal(publicAddress(ip),false,ip)
 assert.equal(publicAddress('93.184.216.34'),true)
 let requests=0
 await assert.rejects(()=>fetchPublicDocument('https://example.com/start',{resolveHost:async host=>host==='example.com'?['93.184.216.34']:['127.0.0.1'],request:async()=>{requests++;return{status:302,headers:{location:'https://internal.example/private'},body:''}}}),/SOURCE_NOT_ALLOWED/)
 assert.equal(requests,1)
 for(const url of ['http://example.com','https://user:pass@example.com','https://localhost','https://example.com/?token=abc'])await assert.rejects(()=>fetchPublicDocument(url),/SOURCE_NOT_ALLOWED|SENSITIVE_INPUT/)
})
test('DNS resolution honours abort and maps resolver failures to a fetch error',async()=>{
 const controller=new AbortController()
 const pending=fetchPublicDocument('https://slow-dns.example/',{resolveHost:()=>new Promise<string[]>(()=>{}),signal:controller.signal})
 setTimeout(()=>controller.abort(),30)
 await assert.rejects(pending,{code:'SOURCE_TIMEOUT'})
 await assert.rejects(()=>fetchPublicDocument('https://missing.example/',{resolveHost:async()=>{throw Object.assign(new Error('ENOTFOUND'),{code:'ENOTFOUND'})}}),{code:'SOURCE_FETCH_FAILED'})
})
test('HTTP transport is bounded by the caller abort even when the injected request never settles',async()=>{
 const controller=new AbortController()
 const pending=fetchPublicDocument('https://slow-http.example/',{resolveHost:async()=>['93.184.216.34'],request:async()=>new Promise<never>(()=>{}),signal:controller.signal})
 setTimeout(()=>controller.abort(),30)
 await assert.rejects(pending,{code:'SOURCE_TIMEOUT'})
})
test('oversized public documents remain rejected',async()=>{
 await assert.rejects(()=>fetchPublicDocument('https://large.example/',{resolveHost:async()=>['93.184.216.34'],request:async()=>({status:200,headers:{'content-type':'text/html'},body:'x'.repeat(2*1024*1024+1)})}),{code:'SOURCE_TOO_LARGE'})
})
test('HTML extraction keeps readable article structure and strips active/navigation content without running scripts',async()=>{
 const r=await extractDocument('<title>Filtering tables</title><nav>Site menu</nav><article><h1>Filtering tables</h1><p>Provide a reset action.</p><script>throw Error("must not run")</script><h2>Empty state</h2><p>Explain why no rows match.</p></article>')
 assert.equal(r.title,'Filtering tables');assert.match(r.text,/Provide a reset action/);assert.match(r.text,/Empty state/);assert.doesNotMatch(r.text,/Site menu|must not run/)
})
test('public source fetching tries another validated address when the first transport is unreachable',async()=>{
 const attempts:string[]=[]
 const result=await fetchPublicDocument('https://dual-stack.example/',{resolveHost:async()=>['2606:50c0:8000::154','185.199.110.133','185.199.111.133'],request:async(_url,address)=>{attempts.push(address);if(address!=='185.199.111.133')throw Error('ENETUNREACH');return{status:200,headers:{'content-type':'text/plain'},body:'source document'}}})
 assert.equal(result.body,'source document');assert.deepEqual(attempts,['185.199.110.133','185.199.111.133'])
})
