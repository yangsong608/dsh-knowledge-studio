/** Persistent local product entry. No credentials or runtime profiles are rewritten. */
import {createServer} from 'node:http'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'
const value=(flag:string)=>{const i=process.argv.indexOf(flag);return i<0?undefined:process.argv[i+1]}
const root=resolve(value('--data-root')||process.env.STUDIO_DATA_ROOT||fileURLToPath(new URL('../.studio-workspace',import.meta.url)))
const port=Number(value('--port')??process.env.STUDIO_PORT??4791)
if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port')
mkdirSync(root,{recursive:true,mode:0o700})
const app=new Application(root),route=managementRoute(capabilities(),app)
const server=createServer((req,res)=>{void route.handler(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500,{'content-type':'application/json'});res.end('{"code":"REQUEST_FAILED"}')})})
server.on('error',e=>{app.close();console.error(e.message);process.exitCode=1})
await new Promise<void>(r=>server.listen(port,'127.0.0.1',r))
console.log(JSON.stringify({url:'http://127.0.0.1:'+(server.address() as any).port+'/kb-app',dataRoot:root,persistent:true,model:'opencode-go/deepseek-v4.1-flash',mode:'local-product-entry',liveDSHClient:false},null,2))
function stop(){server.closeAllConnections();server.close();app.close()}
process.once('SIGINT',stop);process.once('SIGTERM',stop)
