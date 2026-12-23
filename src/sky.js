function glow(ctx,x,y,rad,rgb,alpha=1){
 const g=ctx.createRadialGradient(x,y,0,x,y,rad);
 const rgba=a=>'rgba('+rgb+','+a*alpha+')';
 g.addColorStop(0,rgba(1));g.addColorStop(.15,rgba(.53));g.addColorStop(.42,rgba(.18));g.addColorStop(1,rgba(0));
 ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
}
function flare(ctx,x,y,s,alpha=1){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha*=clamp(alpha);
 glow(ctx,0,0,s*1.34,'255,157,52',.5);
 ctx.fillStyle='#fff5cd';
 ctx.beginPath();ctx.moveTo(0,-s);
 for(let j=0;j<4;j++){
  ctx.quadraticCurveTo(s*.048,-s*.042,s,0);ctx.rotate(PI*.5);
 }
 ctx.fill();ctx.restore();
}
function starTop(ctx,x,y,h,t){
 ctx.save();ctx.translate(x,y);
 const s=h*.055;
 glow(ctx,0,0,s*5.4,'255,150,44',.38+.08*sin(t*1.5));
 glow(ctx,0,0,s*2.4,'255,185,49',.77);
 for(let i=0;i<30;i++){
  ctx.rotate(2.3999);
  ctx.fillStyle='rgba(255,207,106,'+(.14+.08*sin(i))+')';
  ctx.beginPath();ctx.moveTo(-s*.06,0);ctx.lineTo(0,-s*(1.3+.81*sin(i*7.1)));ctx.lineTo(s*.06,0);ctx.fill();
 }
 ctx.restore();ctx.save();ctx.translate(x,y);
 const pts=Array.from({length:10},(_,i)=>[sin(i*PI/5)*s*(i%2?.45:1),-cos(i*PI/5)*s*(i%2?.45:1)]);
 ctx.shadowBlur=s*.38;ctx.shadowColor='#ffc252';ctx.beginPath();pts.forEach(p=>ctx.lineTo(...p));ctx.closePath();
 ctx.fillStyle='#fff3b5';ctx.fill();ctx.strokeStyle='#fff9db';ctx.lineWidth=1.25;ctx.stroke();ctx.shadowBlur=0;
 for(let i=0;i<10;i++){
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(...pts[i]);ctx.lineTo(...pts[(i+1)%10]);ctx.closePath();
  ctx.fillStyle=i%2?'#fffbd2':i===2?'#f2ae38':'#ffd45f';ctx.fill();
 }
 glow(ctx,0,0,s*.95,'255,255,220',.89);flare(ctx,0,0,s*.69);ctx.restore();
}
function sphere(ctx,x,y,r,type){
 const colors=[['#fffde5','#ffde85','#a5570f','#602e0a','#ffd889'],['#fff','#a6d2bc','#125247','#022822','#e7bf73'],['#fff','#fff2d7','#c89e67','#77552f','#fff9df']][type];
 const g=ctx.createRadialGradient(x-r*.31,y-r*.43,0,x,y,r);
 [0,.29,.7,.9,1].forEach((s,i)=>g.addColorStop(s,colors[i]));
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ctx.fillStyle='#fffceb';ctx.beginPath();ctx.arc(x-r*.32,y-r*.44,r*.18,0,TAU);ctx.fill();
}
class Sky{
 constructor(){
  this.static=$('#sky');this.moving=$('#accents');this.c=this.moving.getContext('2d');
  const r=randomStream(831);
  this.snow=Array.from({length:195},()=>[r(),r(),r(),r()]);
  this.balls=Array.from({length:86},(_,i)=>{
   const h=pow((i+1)/87,.78);
   return [h,i*2.399+.36*r(),r(),r()];
  });
 }
 paint(){
  const {w,h,x,y,side:S}=viewport,r=randomStream(7125);
  const dpr=min(1.75,devicePixelRatio||1,sqrt(2700000/(w*h)));
  const ctx=this.static.getContext('2d');
  this.dpr=dpr;
  for(const canvas of [this.static,this.moving]){canvas.width=w*dpr;canvas.height=h*dpr}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#030508';ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  glow(ctx,x,y,S*1.02,'28,42,33',.96);
  glow(ctx,x,y+S*.38,S*.7,'73,41,15',.5);
  glow(ctx,x,h*.11,S*.6,'42,27,11',.44);
  // Granulated amber and blue-green dust clouds, generated once per layout.
  const fog=document.createElement('canvas');fog.width=320;fog.height=192;
  const fc=fog.getContext('2d'),map=fc.createImageData(320,192),grit=map.data;
  const grain=Array.from({length:256*256},r);
  function noise(x,y){
   const ix=Math.floor(x),iy=Math.floor(y),fx=ease(x-ix),fy=ease(y-iy);
   const at=(a,b)=>grain[(a&255)+256*(b&255)];
   return mix(mix(at(ix,iy),at(ix+1,iy),fx),mix(at(ix,iy+1),at(ix+1,iy+1),fx),fy);
  }
  for(let i=0;i<320*192;i++){
   const u=i%320/320,v=Math.floor(i/320)/192;
   let n=0;for(let j=1;j<=16;j*=2)n+=noise(6*u*j,4*v*j)/pow(j,.72);
   const distance=v-.54-.21*sin(5.7*u+.44);
   const f=pow(n,2)*Math.exp(-9*distance*distance)*.61;
   const a=5*pow(n,2)*Math.exp(-23*(v-.78)**2);
   grit[i*4]=3*f+a;grit[i*4+1]=12*f+.6*a;grit[i*4+2]=16*f+.21*a;grit[i*4+3]=255;
  }
  fc.putImageData(map,0,0);ctx.drawImage(fog,0,0,w,h);
  for(let i=0;i<Math.min(4800,w*h/248);i++){
   const u=r(),v=r(),g=r(),p=.25+.83*pow(g,5);
   ctx.globalAlpha=.14+.68*r();ctx.fillStyle=r()<.45?'#ffdfac':'#bcd9f7';
   ctx.beginPath();ctx.arc(u*w,v*h,p,0,TAU);ctx.fill();
   if(g>.95)glow(ctx,u*w,v*h,p*6,'255,188,83',.3);
  }
  ctx.globalAlpha=1;
  for(let i=0;i<w*h/17800;i++){
   const u=r(),v=r();
   if(abs(u-.5)<.24&&v<.22)continue;
   flare(ctx,u*w,v*h,1.4+pow(r(),2)*6,.26+r()*.63);
  }
  // Soft, out-of-focus lights near the lens.
  for(let i=0;i<145;i++){
   const u=r()<.5?pow(r(),2)*.32:1-pow(r(),2)*.32,v=r(),sz=(1+pow(r(),5)*24)*clamp(w/900,.62,1.35);
   const tint=r()<.87?'255,176,72':'195,230,251';
   glow(ctx,w*u,h*v,sz*2.3,tint,.055+.24*r());
   if(sz>7){
    ctx.fillStyle='rgba('+tint+','+(.012+r()*.043)+')';ctx.beginPath();ctx.arc(w*u,h*v,sz*.78,0,TAU);ctx.fill();
   }
  }
  const bottom=y+.477*S;
  ctx.save();ctx.translate(x,bottom);ctx.scale(1,.116);
  glow(ctx,0,0,S*.87,'198,105,26',.49);
  ctx.restore();
  for(let i=0;i<3200;i++){
   const a=r()*TAU,rad=(.17+pow(r(),1.4)*.99)*S;
   const px=x+cos(a)*rad,py=bottom+(sin(a)*rad*.087)+(r()+r()-1)*.038*S;
   ctx.globalAlpha=(1-min(1,rad/S*.84))*(.1+r()*.77);
   ctx.fillStyle=r()<.5?'#efa337':'#fff0be';ctx.fillRect(px,py,r()*2+.3,r()*1.28+.2);
  }
  ctx.globalAlpha=1;
  for(let j=0;j<6;j++){
   const rad=S*(.34+j*.045);
   ctx.beginPath();ctx.ellipse(x,bottom,rad,rad*.126,0,.28+j*2.15,1.44+j*2.15);
   ctx.strokeStyle='rgba(255,197,87,'+(.12+r()*.3)+')';ctx.lineWidth=.6;ctx.stroke();
  }
 }
 draw(engine){
  const {x,y,w,h,side:S}=viewport,c=this.c,q=engine.q,t=q.time,d=this.dpr;
  c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
  c.globalCompositeOperation='source-over';
  const density=(w<600?.56:1)*(engine.level===0?.64:1);
  for(let i=0;i<this.snow.length*density;i++){
   const [a,b,v,f]=this.snow[i],u=a*w+sin(t*.46+i)*14,py=((b+t*(.009+.029*f))%1.06-.03)*h;
   c.globalAlpha=(.26+.58*v)*(.8+.2*sin(t*.84+i));
   if(i%13===0)flare(c,u,py,3+v*6,.81);
   else{
    const rad=.48+pow(f,4)*2.12;
    c.fillStyle=i%3?'#e3e8ed':'#ffe7ac';c.beginPath();c.arc(u,py,rad,0,TAU);c.fill();
    if(f>.92)glow(c,u,py,rad*4,'255,231,199',.27);
   }
  }
  c.globalAlpha=1;
  if(engine.star>.001){
   c.save();c.globalAlpha=engine.star;
   for(const [v,angle,f,a] of this.balls){
    const phi=angle+q.yaw,rad=.018+v*.347,z=sin(phi)*rad;
    if(sin(phi)<-.08)continue;
    const dy=-.385+.791*v+.14*z,depth=1+.13*(z*cos(q.pitch)-dy*sin(q.pitch));
    const u=x+cos(phi)*rad*S*depth,py=y+(dy*cos(q.pitch)+z*sin(q.pitch))*S*depth;
    c.globalAlpha=engine.star*clamp((sin(phi)+.08)*3);
    const size=S*(.0065+.0105*f)*(.69+.53*v);
    if(a<.66){
     glow(c,u,py,size*3.2,'255,161,39',.24);
     sphere(c,u,py,size,a<.19?1:a<.32?2:0);
    }else{
     glow(c,u,py,size*3.75,'255,159,31',.54);
     flare(c,u,py,size*(1+.54*sin(t*1.51+angle)));
    }
   }
   c.globalAlpha=engine.star;
   starTop(c,x,y-.435*S*cos(q.pitch),S,t);c.restore();
  }
 }
}

