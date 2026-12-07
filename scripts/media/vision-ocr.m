#import <Foundation/Foundation.h>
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
