import {writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {fail} from '../shared/errors.ts'
import type {VideoExec} from './video-knowledge.ts'
const source=String.raw`#import <Foundation/Foundation.h>
#import <Vision/Vision.h>
int main(int argc,const char **argv){
 @autoreleasepool {
  if(argc!=2)return 2;
  NSURL *url=[NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
  VNRecognizeTextRequest *request=[[VNRecognizeTextRequest alloc]init];
  request.recognitionLevel=VNRequestTextRecognitionLevelAccurate;
  request.recognitionLanguages=@[@"en-US",@"zh-Hans"];
  request.usesLanguageCorrection=NO;
  VNImageRequestHandler *handler=[[VNImageRequestHandler alloc]initWithURL:url options:@{}];
  NSError *error=nil;
  if(![handler performRequests:@[request] error:&error]){fprintf(stderr,"VISION_OCR_FAILED\n");return 1;}
  NSMutableArray *lines=[NSMutableArray array];
  for(VNRecognizedTextObservation *observation in request.results){VNRecognizedText *text=[[observation topCandidates:1] firstObject];if(text&&text.confidence>=0.25)[lines addObject:@{@"text":text.string,@"confidence":@(text.confidence)}];}
  NSData *data=[NSJSONSerialization dataWithJSONObject:lines options:0 error:&error];
  if(!data)return 1;
  fwrite(data.bytes,1,data.length,stdout);return 0;
 }
}
`
export async function recognizeImage(image:string,directory:string,signal:AbortSignal,exec:VideoExec){
 const program=join(directory,'vision-ocr'),file=join(directory,'vision-ocr.m')
 if(!existsSync(program)){writeFileSync(file,source,{mode:0o600});const built=await exec('/usr/bin/clang',['-fobjc-arc','-framework','Foundation','-framework','Vision','-framework','ImageIO',file,'-o',program],{signal,timeoutMs:60000,maxBytes:1024*1024,cwd:directory});if(built.code!==0)fail('VISION_COMPILER_UNAVAILABLE')}
 const result=await exec(program,[image],{signal,timeoutMs:30000,maxBytes:1024*1024,cwd:directory});if(result.code!==0)fail('VISION_OCR_FAILED');let parsed:any;try{parsed=JSON.parse(result.stdout)}catch{fail('VISION_OCR_FAILED')}if(!Array.isArray(parsed))fail('VISION_OCR_FAILED');return parsed.filter((x:any)=>typeof x.text==='string').map((x:any)=>({text:x.text.slice(0,4000),confidence:Number(x.confidence)}))
}
