const vertex=`
attribute vec4 start, target, tintA, tintB;
uniform vec4 frame; // center and normalized axes
uniform vec4 spin; // yaw, pitch
uniform vec4 flow; // progress, time, scale, force
uniform vec3 galaxy;
uniform float halo;
varying vec3 color;
varying float sparkle;
void main(){
 float id=tintB.a*6.283185;
 float p=smoothstep(0.,1.,clamp((flow.x-.1*tintB.a)/.9,0.,1.));
 vec4 v=mix(start,target,p);
 float spread=4.*p*(1.-p)*flow.w;
 v.xyz+=spread*vec3(cos(id+flow.x*2.),sin(id+flow.x*2.),sin(id*7.))*(.18+.94*fract(id*31.73));
 vec2 xy=vec2(v.x*galaxy.x-v.y*galaxy.y,v.x*galaxy.y+v.y*galaxy.x);
 float x=spin.x*xy.x-spin.y*v.z;
 float z=spin.y*xy.x+spin.x*v.z;
 float y=spin.z*xy.y+spin.w*z;
 z=z*spin.z-xy.y*spin.w;
 float depth=1.+.13*z;
 vec2 pos=vec2(x,y)*depth;
 pos+=vec2(sin(flow.y*.54+id),cos(flow.y*.71+id))*galaxy.z;
 gl_Position=vec4(frame.xy+pos*frame.zw,0.,1.);
 float pulse=.83+.17*sin(id*8.+flow.y*(.7+fract(id*71.)*1.65));
 gl_PointSize=max(1.25,v.w*flow.z*(.99+.21*z)*pulse*(1.+5.7*halo));
 color=(1.-.929*halo)*mix(tintA.rgb,tintB.rgb,p)*pulse*clamp(.85+1.36*z,.27,1.55);
 sparkle=step(.967,tintB.a);
}`;
const fragment=`
precision mediump float;
varying vec3 color;
varying float sparkle;
void main(){
 vec2 p=abs(gl_PointCoord-.5)*2.;
 float d=dot(p,p);
 float b=1.24*exp(-d*6.)+.19*max(0.,1.-d);
 b+=sparkle*.22*exp(-min(p.x,p.y)*24.)*(1.-max(p.x,p.y));
 gl_FragColor=vec4(color*b,1.);
}`;

function gpu(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,powerPreference:'low-power',premultipliedAlpha:true});
 if(!gl)throw Error('WebGL');
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const buffers=['start','target'].map((attr,j)=>{
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  for(const [i,field] of [attr,j?'tintB':'tintA'].entries()){
   const loc=gl.getAttribLocation(program,field);
   gl.enableVertexAttribArray(loc);
   gl.vertexAttribPointer(loc,4,gl.FLOAT,false,32,i*16);
  }
  return buf;
 });
 const uniform=name=>gl.getUniformLocation(program,name);
 const frame=uniform('frame'),spin=uniform('spin'),flow=uniform('flow'),galaxy=uniform('galaxy'),halo=uniform('halo');
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
 gl.clearColor(0,0,0,0);
 // Add to the illuminated sky with screen blending, retaining true transparent pixels.
 canvas.style.mixBlendMode='screen';
 return {
  upload(a,b){
   [a,b].forEach((data,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)});
  },
  draw(q){
   const {x,y,w,h,side}=viewport;
   gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.uniform4f(frame,2*x/w-1,1-2*y/h,side*2/w,-side*2/h);
   gl.uniform4f(spin,cos(q.yaw),sin(q.yaw),cos(q.pitch),sin(q.pitch));
   gl.uniform4f(flow,q.p,q.time,q.scale*q.dpr,q.force);
   gl.uniform3f(galaxy,cos(q.roll),sin(q.roll),q.jitter);
   gl.uniform1f(halo,1);
   gl.drawArrays(gl.POINTS,0,Math.floor(q.count/5));
   gl.uniform1f(halo,0);
   gl.drawArrays(gl.POINTS,0,q.count);
  }
 };
}
// The same interpolation is used for the software fallback and to freeze an interrupted morph.
function sample(a,b,k,q,dest){
 const id=b[k+7]*TAU,p=ease(clamp((q.p-.1*b[k+7])/.9));
 const f=id*31.73;
 const spread=4*p*(1-p)*q.force*(.18+.94*(f-Math.floor(f)));
 for(let j=0;j<8;j++)dest[k+j]=mix(a[k+j],b[k+j],p);
 dest[k]+=spread*cos(id+q.p*2);dest[k+1]+=spread*sin(id+q.p*2);dest[k+2]+=spread*sin(id*7);
}
function cpu(canvas){
 const ctx=canvas.getContext('2d');
 let a,b,data;
 return {
  upload(x,y){a=x;b=y;data=new Float32Array(x.length)},
  draw(q){
   const {x,y,w,h,side}=viewport;
   ctx.setTransform(q.dpr,0,0,q.dpr,0,0);ctx.clearRect(0,0,w,h);
   ctx.globalCompositeOperation='lighter';
   const cx=cos(q.yaw),sx=sin(q.yaw),cy=cos(q.pitch),sy=sin(q.pitch),cr=cos(q.roll),sr=sin(q.roll);
   for(let k=0;k<q.count*stride;k+=stride){
    if(q.p!==1)sample(a,b,k,q,data);
    const d=q.p===1?b:data;
    const u=d[k]*cr-d[k+1]*sr,v=d[k]*sr+d[k+1]*cr;
    const px=u*cx-d[k+2]*sx,z=u*sx+d[k+2]*cx,py=v*cy+z*sy;
    const depth=1+.13*(z*cy-v*sy);
    const sz=d[k+3]*q.scale*.54;
    ctx.globalAlpha=clamp((.7+z)*(.87+.13*sin(q.time+k)));
    ctx.fillStyle='rgb('+[4,5,6].map(j=>Math.round(255*d[k+j])).join(',')+')';
    ctx.fillRect(x+px*side*depth-sz*.5,y+py*side*depth-sz*.5,sz,sz);
   }
   ctx.globalAlpha=1;
  }
 };
}

class Constellation{
 constructor(){
  this.canvas=$('#lights');this.low=params.get('quality')==='low';
  try{if(params.get('renderer')==='canvas')throw Error();this.driver=gpu(this.canvas);this.webgl=true}
  catch{this.fallback()}
  this.canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();this.fallback();this.setQuality(0);this.driver.upload(this.from,this.to);this.size();
  });
  this.max=this.webgl?27000:4600;
  this.setQuality(this.low||!this.webgl||navigator.hardwareConcurrency<=4?0:innerWidth<700?1:2);
  this.from=this.to=createForm('scatter',this.max);
  this.q={yaw:0,pitch:0,roll:0,time:0,p:1,force:0,jitter:0};
  this.yaw=0;this.tilt=0;this.hand=0;this.frames=0;this.lastTest=0;
  this.name='scatter';this.drag=false;
 }
 fallback(){
  const fresh=document.createElement('canvas');fresh.id='lights';fresh.setAttribute('aria-hidden','true');
  this.canvas.replaceWith(fresh);this.canvas=fresh;this.webgl=false;this.driver=cpu(fresh);
 }
 setQuality(level){
  this.level=level;this.count=this.webgl?[8500,17000,27000][level]:4600;
  this.canvas.dataset.quality=['low','medium','high'][level];
  this.canvas.dataset.particles=this.count;this.canvas.dataset.renderer=this.webgl?'webgl':'canvas';
 }
 size(){
  const {w,h}=viewport;
  this.dpr=min(devicePixelRatio||1,[1,1.55,2][this.level],sqrt(3200000/(w*h)));
  this.canvas.width=Math.round(w*this.dpr);this.canvas.height=Math.round(h*this.dpr);
 }
 morph(name,ms=1550){
  const q=this.q,opening=this.name==='scatter',frameChange=this.name==='album'&&name==='album';
  if(q.p===1)this.from=this.to;
  else{
   const frozen=new Float32Array(this.max*stride);
   for(let k=0;k<frozen.length;k+=stride)sample(this.from,this.to,k,q,frozen);
   this.from=frozen;
  }
  this.to=createForm(name,this.max);this.driver.upload(this.from,this.to);
  this.oldAngles=[q.yaw%TAU,q.pitch,q.roll%TAU];this.oldStar=this.star||0;
  this.yaw=0;this.tilt=0;this.hand=0;
  q.force=frameChange?.022:opening?.23:name==='album'?.65:.38;
  q.p=0;this.name=name;this.elapsed=0;this.duration=reduced?380:ms;
 }
 frame(dt,now){
  const q=this.q;
  q.time+=dt*.001*(reduced?.15:1);
  this.elapsed+=dt;q.p=clamp(this.elapsed/this.duration);
  const progress=ease(q.p);
  this.star=mix(this.oldStar,this.name==='tree'?1:0,ease(clamp(this.name==='tree'?(q.p-.58)/.42:q.p*2.8)));
  if(!this.drag&&this.name!=='album'){
   this.yaw+=dt*.001*((this.name==='tree'?.125:this.name==='gift'?.183:0)*(reduced?0:1)+this.hand);
   this.tilt*=Math.exp(-dt*.0017);
  }
  const galaxy=this.name==='galaxy',flat=this.name==='star'||this.name==='heart';
  q.pitch=mix(this.oldAngles[1],this.tilt+(galaxy?-.88:this.name==='gift'?.205:0),progress);
  q.yaw=mix(this.oldAngles[0],this.yaw+(flat?.20*sin(q.time*.53):this.name==='gift'?.35:0),progress);
  q.roll=mix(this.oldAngles[2],galaxy?this.elapsed*.000146*(reduced?.1:1):0,progress);
  q.jitter=reduced?0:.00175;
  q.dpr=this.dpr;q.scale=clamp(viewport.side/417,.9,1.95)*[1.32,1.1,1][this.level]*(this.webgl?1:1.25);
  q.count=this.count;
  this.driver.draw(q);
  this.canvas.renderedFrames=(this.canvas.renderedFrames||0)+1;
  if(!this.lastTest)this.lastTest=now;
  this.frames++;
  if(now-this.lastTest>2400){
   const fps=this.frames*1000/(now-this.lastTest);
   this.frames=0;this.lastTest=now;
   if(this.webgl&&!this.low){
    const level=fps<27?max(0,this.level-1):fps>53&&this.level<1?1:this.level;
    if(level!==this.level){this.setQuality(level);this.size()}
   }
  }
 }
}

