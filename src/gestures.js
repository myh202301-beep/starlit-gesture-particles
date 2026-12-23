// Use palm-normalized distances; the camera image is mirrored only for display.
function classify(lm,aspect=4/3){
 const p=lm.map(pt=>[pt.x*aspect,pt.y]);
 const d=(a,b)=>hypot(p[a][0]-p[b][0],p[a][1]-p[b][1]);
 const width=max(d(5,17),.7*d(0,9),.001);
 const fingers=[8,12,16,20].map(i=>d(i,0)>1.13*d(i-2,0)&&d(i,i-3)>.68*width);
 const [index,middle,ring,little]=fingers;
 const pinch=d(4,8)/width,others=+middle+ring+little;
 const raised=d(8,0)>1.08*d(5,0)&&d(4,0)>width*1.01;
 let label='none';
 if(pinch<.33&&others>=2)label='album';
 else if(!others&&pinch<.47&&raised&&d(8,5)>.33*width)label='heart';
 else if(index&&middle&&!ring&&!little&&d(8,12)>.30*width)label='star';
 else if(index&&others===3&&pinch>.53)label='galaxy';
 else if(!index&&!others&&!raised)label='tree';
 return {label,conf:label==='none'?0:.93,pinchD:pinch,palm:width,
 cx:1-(lm[5].x+lm[17].x+lm[9].x)/3,cy:(lm[5].y+lm[17].y+lm[9].y)/3};
}
class Interaction{
 constructor(){this.filter=new GestureController({enterHoldMs:325,exitHoldMs:145,cooldownMs:290,lostResetMs:260});this.reset()}
 reset(){
  this.filter.reset();this.path=[];this.nextAction=0;this.acted='';this.previous=null;
 }
 update(sample,t,reading){
  if(!sample){
   this.filter.lost(t);this.path=[];this.previous=null;this.acted='';
   return {text:'等待手势',velocity:0};
  }
  const out=this.filter.update({...sample,t});
  const result={text:words.labels[out.label]||'等待手势',velocity:0};
  if(!out.committed)this.acted='';
  if(reading){
   result.text='挥手翻页';
   if(sample.label==='galaxy'&&t>=this.nextAction){
    this.path.push([t,out.cx,out.cy]);
    this.path=this.path.filter(a=>t-a[0]<=550);
    const [start,x,y]=this.path[0],delta=out.cx-x;
    if(t-start>=115&&abs(delta)>.178&&abs(out.cy-y)<.18){
     result.page=delta<0?1:-1;result.text=delta<0?'下一张':'上一张';this.path=[];this.nextAction=t+990;
    }
   }else this.path=[];
   if(out.label!=='tree')return result;
  }else if(this.previous!==null&&t-this.previous[0]<240){
   const d=out.cx-this.previous[1];result.velocity=abs(d)>.003?clamp(42*d,-1.65,1.65):0;
  }
  this.previous=[t,out.cx];
  if(out.committed&&out.label===sample.label&&this.acted!==out.label&&t>=this.nextAction){
   this.acted=out.label;this.nextAction=t+960;result.shape=out.label;
  }
  return result;
 }
}
const hands={
 token:0,stream:null,task:null,active:false,raf:0,last:0,previous:-1,control:new Interaction(),
 reset(){this.control.reset();this.last=0;this.previous=-1;engine.hand=0},
 status(s){if($('#signal').textContent!==s)$('#signal').textContent=s},
 button(active){
  const b=$('#camera'),name=active?'关闭手势':'开启手势互动';
  b.setAttribute('aria-pressed',active);b.setAttribute('aria-label',name);$('#camera span').textContent=name;
  $('#panel').hidden=!active;
 },
 async start(){
  const embedded=/MicroMessenger|\bQQ\//i.test(navigator.userAgent);
  const explain=embedded?'请用右上角菜单在手机浏览器打开。':'请使用 Chrome、Edge 或 Safari 打开本机预览或 HTTPS 页面。';
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||location.protocol==='file:'){
   toast('手势需要安全的浏览器环境。'+explain+' 触屏仍可使用。',6200);return;
  }
  const token=++this.token;this.active=true;this.button(true);this.status('等待授权');
  this.preview(true);
  try{
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:20}},audio:false});
   if(this.token!==token){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream;
   stream.getTracks().forEach(track=>track.onended=()=>{if(this.token===token){this.stop();toast('摄像头已断开，仍可触控操作。')}});
   const video=$('video');video.srcObject=stream;await video.play();
   if(this.token!==token)return;
   this.status('加载识别模型');
   const {FilesetResolver,HandLandmarker}=await import('./hands/vision_bundle.mjs');
   const base=new URL('hands/',document.baseURI).href;
   const files=await FilesetResolver.forVisionTasks(base.slice(0,-1));
   if(this.token!==token)return;
   const task=await HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:base+'hand_landmarker.task',delegate:'CPU'},
    runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.58,minHandPresenceConfidence:.58,minTrackingConfidence:.53
   });
   if(this.token!==token){task.close();return}
   this.task=task;this.reset();this.status('等待手势');this.tick(token);
   toast('保持手势片刻即可切换，点「?」查看动作。');
  }catch(e){
   if(token!==this.token)return;
   const text=e.name==='NotAllowedError'?'摄像头未获授权。':this.stream?'手势模型或视频加载失败。':'无法使用摄像头。';
   this.stop();toast(text+(embedded?explain:'')+'可继续点击、拖动和翻页。',5500);
  }
 },
 tick(token){
  if(token!==this.token||!this.task)return;
  const v=$('video'),t=performance.now();
  if(!document.hidden&&$('#help').hidden&&$('#zoom').hidden&&v.readyState>=2&&t-this.last>=(engine.level?70:105)&&v.currentTime!==this.previous){
   try{
    this.previous=v.currentTime;this.last=t;
    const lm=this.task.detectForVideo(v,t).landmarks[0];
    const action=this.control.update(lm?classify(lm,v.videoWidth/v.videoHeight):null,t,current==='album');
    engine.hand=action.velocity;this.status(action.text);
    if(action.shape&&current!==action.shape)change(action.shape);
    if(action.page)turn(action.page);
   }catch{this.stop();toast('手势识别中断，仍可点击操作。');return}
  }
  this.raf=requestAnimationFrame(()=>this.tick(token));
 },
 preview(show){$('.feed').hidden=!show;$('#showVideo').hidden=show},
 stop(){
  ++this.token;cancelAnimationFrame(this.raf);this.active=false;
  if(this.stream)this.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});
  this.stream=null;$('video').srcObject=null;
  try{this.task?.close()}catch{}this.task=null;
  this.button(false);this.reset();$('#help').hidden=true;
 }
};
$('#camera').onclick=()=>hands.active?hands.stop():hands.start();
$('#guide').onclick=()=>{$('#help').hidden=false;engine.hand=0};
$('#dismiss').onclick=()=>$('#help').hidden=true;
$('#hideVideo').onclick=()=>hands.preview(false);
$('#showVideo').onclick=()=>hands.preview(true);
