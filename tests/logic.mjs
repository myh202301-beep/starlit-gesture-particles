import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const src=name=>fs.readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const lib=['filter','settings','forms','gestures'].map(name=>src(name).split('const hands={')[0]).join('\n');
const scope={URLSearchParams,performance,location:{search:''},window:{},matchMedia:()=>({matches:false}),document:{querySelector:()=>null}};
const {classify,Interaction,createForm,viewport}=vm.runInNewContext(lib+';({classify,Interaction,createForm,viewport})',scope);
function hand(kind,x=.5){
 const lm=Array.from({length:21},()=>({x,y:.65}));
 lm[0]={x,y:.83};lm[4]={x:x-.18,y:.56};
 for(let i=0;i<4;i++){
  const up=kind==='galaxy'||(kind==='star'&&i<2)||(kind==='album'&&i>0);
  const cx=x+(i-1.5)*.072;
  lm[5+i*4]={x:cx,y:.59};
  lm[6+i*4]={x:cx,y:up?.44:.52};
  lm[8+i*4]={x:cx+(up?(i-1.5)*.024:0),y:up?.29:.68};
 }
 if(kind==='heart'||kind==='album'){
  lm[4]={x:x-.1,y:.447};lm[8]={x:x-.096,y:.429};
 }
 return classify(lm,1);
}
const answers={};
for(const name of ['tree','galaxy','star','heart','album']){
 const h=hand(name),input=new Interaction(),actions=[];
 assert.equal(h.label,name);
 for(let t=0;t<1400;t+=75){
  const result=input.update(h,t,false);if(result.shape)actions.push([result.shape,t]);
 }
 assert.equal(actions.length,1);assert.equal(actions[0][0],name);assert.ok(actions[0][1]>=325);
 answers[name]=actions[0][1];
}
for(const direction of [-1,1]){
 const input=new Interaction(),pages=[];
 for(let t=0;t<=630;t+=70){
  const result=input.update(hand('galaxy',.5+direction*(t-315)/1100),t,true);
  assert.ok(!result.shape);
  if(result.page)pages.push(result.page);
 }
 assert.deepEqual(pages,[direction]);
}
const ctrl=new Interaction();
for(let i=0;i<30;i++){
 const result=ctrl.update(hand(i%2?'star':'heart'),70*i,false);assert.ok(!result.shape);
}
assert.equal(ctrl.update(null,2210,false).velocity,0);
const sample=hand('galaxy');
assert.notEqual(new Interaction().update(sample,0,false).shape,'galaxy');
Object.assign(viewport,{w:390,photoY:385,photoW:329,photoH:283,y:420,side:396});
for(const name of ['scatter','tree','heart','star','galaxy','gift','album']){
 const data=createForm(name,27000);assert.equal(data.length,27000*8);assert.ok(data.every(Number.isFinite));
}
console.log(JSON.stringify({stableCommitMs:answers,bidirectionalWave:true,alternatingRejected:true,finiteParticleSets:7}));

