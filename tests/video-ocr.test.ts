import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import {extractVideoFrames,ocrLocalVideo} from '../src/host/video-ocr.ts'

test('OCR refuses non-Douyin URLs before invoking a downloader',async()=>{
 let calls=0
 await assert.rejects(extractVideoFrames({url:'https://example.com/video',directory:tmpdir(),exec:async()=>{calls++;return{code:0,stdout:'',stderr:''}}}))
 assert.equal(calls,0)
})
test('real local video sampling uses native Vision and retains the observed frame time',{skip:process.platform!=='darwin'},async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-real-ocr-'));t.after(()=>rmSync(root,{recursive:true,force:true}))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
 try{const page=await browser.newPage({viewport:{width:1280,height:720}});await page.setContent('<body style="margin:0;background:white;color:black;font:56px Arial;padding:80px">github.com/acme/skill</body>');await page.screenshot({path:join(root,'text.png')})}finally{await browser.close()}
 const video=join(root,'source.mp4');execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-loop','1','-i',join(root,'text.png'),'-t','6','-r','12','-c:v','libx264','-pix_fmt','yuv420p',video],{stdio:'pipe'})
 const evidence=await ocrLocalVideo({videoPath:video,directory:join(root,'frames')})
 assert.ok(evidence.sampledFrames>=1&&evidence.sampledFrames<=24)
 assert.ok(evidence.lines.some(x=>/github\.com\/acme\/skill/i.test(x.text)))
 assert.equal(evidence.lines[0]!.timeStartMs,0)
 assert.equal(evidence.lines[0]!.timeEndMs,5000)
 assert.ok(evidence.warnings.some(x=>x.includes('不是完整')))
})
