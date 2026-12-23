// One packed row per light: x,y,z, sprite diameter, red, green, blue, sparkle.
const stride=8;
function createForm(name,n){
 const out=new Float32Array(n*stride),r=randomStream(31927),rand=()=>r()-.5,noise=()=>rand()+rand()+rand();
 const amber=[1,.52,.137],pearl=[1,.925,.73],gold=[1,.737,.326],pine=[.19,.61,.4],ice=[.55,.81,.79];
 const star=Array.from({length:10},(_,i)=>[sin(i*PI/5)*(i%2?.215:.47),-cos(i*PI/5)*(i%2?.215:.47)]);
 for(let i=0;i<n;i++){
  const k=i*stride,u=r(),v=r(),a=r()*TAU,t=r(),seed=r();
  let x,y,z,c=seed>.85?pearl:seed<.45?amber:gold,s=1.1+pow(r(),3)*2.5,b=.45+r()*.65,f=r();
  if(name==='scatter'){
   const rad=.5+pow(u,.62)*1.57;x=cos(a)*rad;y=sin(a)*rad;z=rand();b*=.52;
  }else if(name==='tree'){
   // Drooping tiers of boughs, with tips gathered into narrow radial sprays.
   const h=pow(u,.702);
   const tier=h*10,base=Math.floor(tier),edge=tier-base;
   const phi=TAU*Math.floor(v*(14+base*3))/(14+base*3)+base*2.4+rand()*.16;
   let radius=(.028+.355*(base+1)/10)*(.32+.68*pow(edge,.48))*(.87+.12*r());
   x=cos(phi)*radius;z=sin(phi)*radius;
   y=-.401+.818*(base+pow(edge,1.52))/10+.019*noise()+z*.145;
   if(t<.46){
    c=r()<.65?pine:ice;s=1.3+r()*2.1;b*=.23+.29*edge;
   }else if(t<.665){
    s=1+r()*2.25;b*=.55+.56*edge;
   }else if(t<.916){
    // The gold garland is a helix, with a bright core and translucent outskirts.
    const q=pow(u,.8),p=q*TAU*5.18+1.83;
    const spread=t<.835?.004:.021;
    radius=(.017+.363*q)*(.998+.046*sin(3*p)) +spread*noise();
    x=cos(p)*radius;z=sin(p)*radius;
    y=-.409+q*.823+.016*sin(p+.5)+.133*z+noise()*spread+.003*cos(p*8);
    c=seed<.32?pearl:seed<.82?gold:amber;
    b*=.57+.51*(sin(p)*.5+.5);s=1.2+r()*2.51;
   }else if(t<.966){
    const q=pow(u,.7),p=a,rad=(.024+.342*q)*(.8+r()*.21);
    x=cos(p)*rad;z=sin(p)*rad;y=-.395+.801*q+.132*z;
    c=r()<.55?gold:pearl;s=2.5+r()*4;b=1.2;
   }else{
    const rad=.055+.472*h+.12*r();x=cos(a)*rad;z=sin(a)*rad;
    y=-.41+h*.83+noise()*.11;b*=.5;
   }
  }else if(name==='heart'){
   const edge=t<.45?.992+noise()*.022:pow(v,.5);
   x=.443*pow(sin(a),3)*edge;
   y=-.028*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))*edge-.064;
   z=.14*sqrt(max(0,1-edge*edge))*(u>.5?1:-1)+noise()*.02;
   if(t<.2){x*=1.055;y*=1.055}
   c=seed<.45?[1,.42,.245]:seed<.73?[1,.764,.548]:gold;
   if(t>.9){x+=noise()*.15;y+=noise()*.15;b*=.6}
  }else if(name==='star'){
   const j=Math.floor(t*10),p=star[j],q=star[(j+1)%10];
   const edge=u<.28?1+noise()*.014:u<.46?.91+noise()*.013:sqrt(r());
   x=mix(p[0],q[0],v)*edge;y=mix(p[1],q[1],v)*edge+.033;
   z=.142*(1-edge)*(seed>.5?1:-1);
   if(u>.915){x+=noise()*.17;y+=noise()*.17;b*=.66}
   else if(u>.79){x=p[0]*v+noise()*.004;y=p[1]*v+.033+noise()*.004}
  }else if(name==='galaxy'){
   const rad=.004+.55*pow(u,1.33),p=TAU*Math.floor(v*4)/4+rad*10+noise()*(t<.7?.28:1.7);
   const fit=min(1,viewport.w/(1.17*viewport.side));
   x=cos(p)*rad*fit;y=sin(p)*rad*fit;z=noise()*(.012+.09*expFall(rad*14));
   c=seed<.22?ice:seed<.49?pearl:seed<.78?gold:amber;
   s=1.09+r()*2.77;b*=1.06-rad*.29;
  }else if(name==='gift'){
   if(t<.78){
    const lid=t<.18,half=lid?.346:.321;
    const axis=r()<.5?1:-1,side=r()<.5;
    let m=(u-.5)*2*half;
    let level=lid?-.132+v*.095:-.029+v*.408;
    if(r()<.2)level=lid?(r()<.5?-.132:-.037):.379;
    if(r()<.11)m=signOf(m)*half;
    else if(r()<.32)m=rand()*.081;
    x=side?m:axis*half;z=side?axis*half:m;y=level;
    if(lid && r()<.22){x=rand()*.68;z=rand()*.68;y=-.132}
    const band=min(abs(x),abs(z))<.052;
    if(!band&&v>.035&&v<.97&&abs(m)<half-.003&&level!==.379){
     c=lid?amber:seed<.78?pine:gold;b*=lid?.85:.72;
    }else{c=seed>.6?pearl:gold;s+=1.12}
   }else{
    const side=u<.5?1:-1,angle=v*TAU;
    x=side*(.14+.142*cos(angle))+noise()*.012;
    y=-.156-.142*(1+cos(angle))*.61+.083*sin(angle)+noise()*.013;z=rand()*.128;
    c=r()<.43?pearl:gold;
   }
   y+=z*.033;
  }else{
   const w=(viewport.photoW+19)/viewport.side,h=(viewport.photoH+19)/viewport.side;
   const d=r()>.5?1:-1,dist=t<.20?.005:t<.56?.03:.23;
   let off=abs(noise())*dist;
   if(u<w/(w+h)){x=(v-.5)*(w+off);y=d*(h*.5+off)}
   else{x=d*(w*.5+off);y=(v-.5)*(h+off)}
   y+=(viewport.photoY-viewport.y)/viewport.side;z=0;b*=t<.2?.42:t<.56?.21:.38;s*=.66;
  }
  if(name!=='album' && name!=='scatter' && i%36===0){s+=2.6;b*=1.5}
  out[k]=x;out[k+1]=y;out[k+2]=z;out[k+3]=s;
  out[k+4]=c[0]*b;out[k+5]=c[1]*b;out[k+6]=c[2]*b;out[k+7]=f;
 }
 return out;
}
const signOf=x=>x<0?-1:1,expFall=x=>Math.exp(-x);

