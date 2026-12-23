const words={
  title:'Starlit Particles',
  subtitle:'Interactive WebGL Particle Morphing & Hand-Gesture Showcase',
  greeting:'Swipe or use hand gestures to explore the synthetic demo gallery.',
  ending:'End of demo gallery. Return to the particle tree anytime.',
  labels:{tree:'Fist · Tree',heart:'Crossed · Heart',star:'Victory · Star',galaxy:'Open Palm · Nebula',album:'Pinch · Gallery',none:'Waiting for gesture'}
};
const $=selector=>document.querySelector(selector);
const PI=Math.PI, TAU=2*PI, {sin,cos,pow,hypot,min,max,abs,sqrt}=Math;
const clamp=(v,l=0,h=1)=>min(h,max(l,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=x=>x*x*(3-2*x);
const randomStream=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const photos=window.ALBUM||[];
const params=new URLSearchParams(location.search);
const viewport={w:0,h:0,x:0,y:0,side:1,photoW:0,photoH:0};
const stage=$('#stage');
let current='tree',page=0,stamp=0;
let toastTimer;
function toast(text,ms=3600){
 const m=$('#message');m.textContent=text;m.classList.add('visible');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>m.classList.remove('visible'),ms);
}
