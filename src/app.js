const engine=new Constellation(),sky=new Sky();
const world=$('#world'),album=$('#album'),photo=$('#photo'),zoom=$('#zoom'),big=$('#zoom img');
const buttons=Array.from(document.querySelectorAll('nav button'));
$('h1').textContent=words.title;$('.sub span').textContent=words.subtitle;
let revealTimer,lastTime=0,loop=0,photoTicket=0,finishTimer;
function layout(){
 const rect=stage.getBoundingClientRect(),v=viewport;
 const changed=v.w!==world.clientWidth||v.h!==world.clientHeight||v.y!==rect.top+rect.height/2;
 v.w=world.clientWidth;v.h=world.clientHeight;v.x=v.w/2;v.y=rect.top+rect.height/2;
 v.side=max(1,min(v.w*1.02,rect.height*.973));
 if(current==='album'&&photos[page]){
  const item=photos[page],mat=$('#mat').getBoundingClientRect();
  v.photoY=mat.top+mat.height/2;
  const scale=min((v.w-min(114,v.w*.16))/item.w,max(24,mat.height-30)/item.h,max(1,300/max(item.w,item.h)));
  v.photoW=item.w*scale;v.photoH=item.h*scale;
  Object.assign(photo.style,{left:v.x+'px',top:v.photoY+'px',width:v.photoW+'px',height:v.photoH+'px'});
 }
 if(changed){engine.size();sky.paint()}
}
let resizeId;
addEventListener('resize',()=>{
 cancelAnimationFrame(resizeId);
 resizeId=requestAnimationFrame(()=>{layout();if(current==='album')engine.morph('album',460);if(!zoom.hidden)zoomTo(1)});
});
function animate(now){
 const dt=lastTime?min(80,now-lastTime):16;
 if(!lastTime||dt>=(reduced||(!engine.webgl)?31:14)){
  engine.frame(dt,now);sky.draw(engine);
  if(engine.name!=='scatter'&&engine.q.p>=.87)world.classList.add('ready');
  lastTime=now;stamp=now;
 }
 loop=requestAnimationFrame(animate);
}
function restoreButton(){
 $('#previous').disabled=page===0;$('#next').disabled=page===photos.length-1;
 $('#number').innerHTML=String(page+1).padStart(2,'0')+' <span>/ '+photos.length+'</span>';
 $('#greeting').textContent=words.greeting;
 clearTimeout(finishTimer);
 if(page===photos.length-1)finishTimer=setTimeout(()=>{
  $('#greeting').animate?.([{opacity:.15},{opacity:1}],{duration:800});
  $('#greeting').textContent=words.ending;
 },1250);
}
function loadPhoto(enter=false){
 const item=photos[page],ticket=++photoTicket;
 restoreButton();layout();
 engine.morph('album',enter?2120:590);
 const im=new Image();im.alt=page===0?'集体合照':'回忆照片 '+(page+1);
 let ready=false,arrived=!enter;
 function show(){
  if(ticket!==photoTicket||!arrived||!ready)return;
  photo.querySelectorAll('img').forEach(prev=>{
   prev.classList.remove('active');
   setTimeout(()=>prev.remove(),550);
  });
  photo.append(im);photo.classList.add('show');
  im.getBoundingClientRect();im.classList.add('active');
 }
 clearTimeout(revealTimer);
 if(enter)revealTimer=setTimeout(()=>{arrived=true;show()},reduced?280:1740);
 im.onload=()=>{ready=true;show()};
 im.onerror=()=>{
  if(ticket!==photoTicket)return;
  photo.querySelectorAll('img').forEach(prev=>prev.remove());
  photo.classList.add('show');toast('这张照片暂时无法加载，可继续翻页或返回。');
 };
 im.src=item.src;
}
function change(name){
 if(name===current&&current==='album')return;
 clearTimeout(toastTimer);$('#message').classList.remove('visible');
 if(!zoom.hidden)closeZoom();
 if(name==='album'&&!photos.length){toast('相册清单无法读取，仍可体验星光造型。');return}
 const wasAlbum=current==='album';
 current=name;world.dataset.mode=name;world.classList.add('ready');
 buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.shape===name));
 if(name==='album'){
  page=0;world.classList.add('reading');album.hidden=false;
  hands.reset();loadPhoto(true);
 }else{
  if(wasAlbum){
   hands.reset();photoTicket++;clearTimeout(revealTimer);clearTimeout(finishTimer);
   photo.classList.remove('show');world.classList.remove('reading');
   setTimeout(()=>{if(current!=='album'){album.hidden=true;photo.querySelectorAll('img').forEach(im=>im.remove())}},580);
   layout();
  }
  engine.morph(name,wasAlbum?1950:1550);
 }
}
function turn(delta){
 if(!zoom.hidden||current!=='album'||!photo.classList.contains('show'))return;
 const next=clamp(page+delta,0,photos.length-1);
 if(page!==next){page=next;loadPhoto()}
}
buttons.forEach(b=>b.onclick=()=>change(b.dataset.shape));
$('#open').onclick=()=>change('album');
$('#return').onclick=()=>change('tree');
$('#previous').onclick=()=>turn(-1);$('#next').onclick=()=>turn(1);
const touch=$('#touch');
let dragId,px,py,swipe,blockClick=0;
touch.onpointerdown=e=>{
 if(current==='album')return;
 touch.setPointerCapture(e.pointerId);dragId=e.pointerId;px=e.clientX;py=e.clientY;engine.drag=true;
};
touch.onpointermove=e=>{
 if(e.pointerId!==dragId)return;
 engine.yaw+=(e.clientX-px)*4.6/viewport.side;
 engine.tilt=clamp(engine.tilt+(e.clientY-py)*2.4/viewport.side,-.63,.63);
 px=e.clientX;py=e.clientY;
};
touch.onlostpointercapture=()=>{engine.drag=false;dragId=null};
album.onpointerdown=e=>{
 if(e.target.closest('.bookmark'))return;
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
};
album.onpointerup=e=>{
 if(!swipe||swipe.id!==e.pointerId)return;
 const dx=e.clientX-swipe.x;
 if(abs(dx)>36&&abs(dx)>1.2*abs(e.clientY-swipe.y)){
  blockClick=performance.now()+350;turn(dx<0?1:-1);
 }
 swipe=null;
};
album.onpointercancel=()=>{swipe=null};
let scale=1,tx=0,ty=0,gap=0,points=new Map(),prevFocus;
function zoomTo(value,x=innerWidth/2,y=innerHeight/2){
 const prior=scale;scale=clamp(value,1,5);
 const dx=x-innerWidth/2,dy=y-innerHeight/2;
 const fit=min(innerWidth/big.naturalWidth,innerHeight/big.naturalHeight);
 const limitX=max(0,(fit*big.naturalWidth*scale-innerWidth)/2)||0;
 const limitY=max(0,(fit*big.naturalHeight*scale-innerHeight)/2)||0;
 tx=clamp(dx+(tx-dx)*scale/prior,-limitX,limitX);ty=clamp(dy+(ty-dy)*scale/prior,-limitY,limitY);
 big.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
 $('#percent').textContent=Math.round(scale*100)+'%';
}
function openZoom(){
 if(performance.now()<blockClick||!photo.querySelector('img.active'))return;
 prevFocus=document.activeElement;big.src=photo.querySelector('img.active').src;big.alt=photo.querySelector('img.active').alt;
 zoom.hidden=false;tx=ty=0;zoomTo(1);$('#exitZoom').focus();
 for(const el of [$('header'),album,$('#panel')])el.inert=true;
}
function closeZoom(){
 zoom.hidden=true;points.clear();gap=0;big.removeAttribute('src');
 for(const el of [$('header'),album,$('#panel')])el.inert=false;
 prevFocus?.focus();
}
photo.onclick=openZoom;
$('#exitZoom').onclick=closeZoom;
$('#plus').onclick=()=>zoomTo(scale+.5);$('#minus').onclick=()=>zoomTo(scale-.5);
zoom.onwheel=e=>{e.preventDefault();zoomTo(scale*Math.exp(-e.deltaY*.002),e.clientX,e.clientY)};
zoom.ondblclick=e=>{if(!e.target.closest('button'))zoomTo(scale>1?1:2.4,e.clientX,e.clientY)};
zoom.onpointerdown=e=>{
 if(e.target.closest('button'))return;
 zoom.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);gap=0;
};
zoom.onpointermove=e=>{
 if(!points.has(e.pointerId))return;
 const old=points.get(e.pointerId);
 points.set(e.pointerId,[e.clientX,e.clientY]);
 if(points.size===2){
  const [a,b]=Array.from(points.values()),distance=hypot(a[0]-b[0],a[1]-b[1]);
  if(gap)zoomTo(scale*(distance/gap),(a[0]+b[0])/2,(a[1]+b[1])/2);
  gap=distance;
 }else if(points.size===1){
  tx+=e.clientX-old[0];ty+=e.clientY-old[1];zoomTo(scale);
 }
};
zoom.onlostpointercapture=e=>{points.delete(e.pointerId);gap=0};
photo.addEventListener('touchstart',e=>{
 if(e.touches.length===2){
  openZoom();const [a,b]=e.touches;gap=hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 }
},{passive:true});
photo.addEventListener('touchmove',e=>{
 if(!zoom.hidden&&e.touches.length===2&&gap){
  const [a,b]=e.touches,d=hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  zoomTo(scale*d/gap,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);gap=d;
 }
},{passive:true});
addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(!$('#help').hidden)$('#help').hidden=true;
  else if(!zoom.hidden)closeZoom();else change('tree');
 }
 if(!zoom.hidden||!$('#help').hidden)return;
 const d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
 if(d){if(current==='album')turn(d);else buttons[(buttons.findIndex(b=>b.dataset.shape===current)+5+d)%5].click()}
});
function pause(){
 cancelAnimationFrame(loop);lastTime=0;engine.lastTest=0;engine.frames=0;
 hands.stop();music.pause();
}
function resume(){
 cancelAnimationFrame(loop);loop=requestAnimationFrame(animate);
}
document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
addEventListener('pagehide',pause);addEventListener('pageshow',resume);
layout();engine.morph('tree',2340);world.dataset.mode='tree';resume();

