import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {ComfyProvider} from '../src/host/comfyui-provider.ts'

test('native protected ComfyUI proxy retains Bearer when downloading video',async t=>{
 const server=createServer((req,res)=>{
  if(req.headers.authorization!=='Bearer fake-native-comfy-key'){res.writeHead(401);res.end();return}
  res.writeHead(200,{'content-type':'video/mp4'});res.end('native-video-bytes')
 })
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close()})
 const address=server.address();assert(address&&typeof address!=='string')
 process.env.STUDIO_NATIVE_COMFY_DOWNLOAD_TEST='fake-native-comfy-key';t.after(()=>delete process.env.STUDIO_NATIVE_COMFY_DOWNLOAD_TEST)
 const baseUrl=`http://127.0.0.1:${address.port}/comfyui`,provider=new ComfyProvider({baseUrl,apiKeyEnv:'STUDIO_NATIVE_COMFY_DOWNLOAD_TEST',mode:'native'})
 const bytes=await provider.download(baseUrl+'/view?filename=clip.mp4&type=output',AbortSignal.timeout(3000))
 assert.equal(bytes.toString(),'native-video-bytes')
})
