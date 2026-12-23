// Original 6/8 music-box miniature. All notes synthesized locally.
const music={
 ctx:null,playing:false,timer:0,step:0,next:0,
 async toggle(){
  if(this.playing){this.pause();return}
  try{
   if(!this.ctx){
    this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    this.gain=this.ctx.createGain();this.gain.gain.value=.22;this.gain.connect(this.ctx.destination);
   }
   await this.ctx.resume();
   this.next=this.ctx.currentTime+.04;this.playing=true;
   this.tick();this.timer=setInterval(()=>this.tick(),250);this.status();
  }catch{toast('此浏览器暂时无法播放音乐。')}
 },
 status(){
  const btn=$('#music');btn.setAttribute('aria-pressed',this.playing);
  btn.title=this.playing?'暂停音乐':'开启音乐';btn.setAttribute('aria-label',btn.title);
 },
 pause(){
  if(!this.playing)return;
  this.playing=false;this.ctx.suspend().catch(()=>{});clearInterval(this.timer);this.status();
 },
 note(midi,at,level,length){
  const freq=440*2**((midi-69)/12);
  for(const [ratio,g] of [[1,1],[2.004,.19],[3.007,.047]]){
   const o=this.ctx.createOscillator(),amp=this.ctx.createGain();
   o.frequency.value=freq*ratio;o.connect(amp);amp.connect(this.gain);
   amp.gain.setValueAtTime(.00001,at);
   amp.gain.exponentialRampToValueAtTime(level*g,at+.025);
   amp.gain.exponentialRampToValueAtTime(.00001,at+length/Math.sqrt(ratio));
   o.start(at);o.stop(at+length+.05);o.onended=()=>{o.disconnect();amp.disconnect()};
  }
 },
 tick(){
  const chords=[[50,57,66],[47,54,62],[43,50,59],[45,52,61],[50,57,66],[42,49,57],[43,50,59],[45,52,61]];
  const tune=[[78,0,76,74,0,69],[71,0,0,74,0,78],[79,0,78,76,0,74],[73,0,0,69,0,0],[76,0,78,81,0,85],[83,0,81,78,0,74],[76,0,0,79,78,76],[74,0,0,0,0,0]];
  let now=this.ctx.currentTime;if(this.next<now)this.next=now+.04;
  while(this.next<now+.58){
   const bar=Math.floor(this.step/6)%8,k=this.step%6,note=tune[bar][k];
   this.note(chords[bar][[0,1,2,1,2,1][k]],this.next,k?.113:.18,2.7);
   if(note)this.note(note,this.next+.022,.135,2.32);
   this.step++;this.next+=.347;
  }
 }
};
$('#music').onclick=()=>music.toggle();

