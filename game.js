const $=x=>document.getElementById(x), canvas=$('game'), c=canvas.getContext('2d',{alpha:false});
const W=600,H=570,L=24,R=576,OX=300,OY=64,B=8,Y=526,DT=1/120,TAU=Math.PI*2;
const C={burst:'#ff985e',normal:'#bc91fb',prism:'#74f7df'};
const layouts=[
 {name:'PRISM ALLEY',rows:[
 [[88,142],[163,135],[231,155],[300,173],[373,155],[439,135],[512,142]],
 [[123,214],[190,225],[260,234],[340,234],[411,225],[476,214]],
 [[76,287],[150,288],[226,308],[300,326],[374,308],[450,288],[524,287]],
 [[118,365],[195,376],[265,402],[335,402],[405,376],[482,365]],
 [[195,460],[300,469],[405,460]]],burst:[1,3,5,9,12,15,17,18,22,26,27],prism:[7,11,24]},
 {name:'GRAVITY WALTZ',rows:[
 [[97,152],[177,163],[251,133],[349,133],[423,163],[503,152]],
 [[79,231],[150,220],[225,220],[300,208],[375,220],[450,220],[521,231]],
 [[117,295],[190,304],[262,282],[338,282],[410,304],[483,295]],
 [[78,360],[156,365],[230,364],[300,389],[370,364],[444,365],[522,360]],
 [[144,437],[227,452],[373,452],[456,437]]],burst:[0,2,4,7,10,13,15,18,20,22,25,28],prism:[6,12,16,23]},
 {name:'CHROMA RIOT',rows:[
 [[83,169],[156,139],[233,164],[300,137],[367,164],[444,139],[517,169]],
 [[114,229],[187,233],[261,220],[339,220],[413,233],[486,229]],
 [[74,308],[148,290],[223,320],[300,287],[377,320],[452,290],[526,308]],
 [[116,374],[189,410],[260,373],[340,373],[411,410],[484,374]],
 [[145,470],[223,481],[300,463],[377,481],[455,470]]],burst:[1,3,5,7,10,13,16,18,21,22,25,28,30],prism:[8,12,15,17,26,29]}
];
const icons={
 split:'<circle cx="32" cy="19" r="5"/><path d="M32 25v9m0 0L16 45m16-11 16 11"/><circle cx="13" cy="47" r="6"/><circle cx="51" cy="47" r="6"/>',
 well:'<circle cx="32" cy="32" r="10"/><ellipse cx="32" cy="32" rx="26" ry="12" transform="rotate(-32 32 32)"/><circle cx="53" cy="16" r="3"/>',
 bucket:'<path d="M10 28h44l-6 21H16zM14 35h36M32 8v15m-5-5 5 5 5-5"/>',
 echo:'<circle cx="21" cy="32" r="9"/><path d="M33 21q14 11 0 22m7-29q23 18 0 36M17 32h8m-4-4v8"/>',
 rail:'<path d="M14 9v46m36-46v46M20 43l24-19m-10 0h10v10"/><circle cx="23" cy="41" r="4"/>'
};
const loot={
 split:{name:'Split Ball',tag:'MULTIBALL',desc:'First Burst peg each shot splits the ball in two.',col:'#ffd08d'},
 well:{name:'Black Hole Pegs',tag:'GRAVITY',desc:'Teal pegs pull in and slingshot nearby balls.',col:'#ad9cff'},
 bucket:{name:'Wide Mouth',tag:'RECOVERY',desc:'Wider bucket moves slower and scores bigger catches.',col:'#81f6df'},
 echo:{name:'Echo Chamber',tag:'COMBO',desc:'Every fourth peg releases a shock ring that tags neighbors.',col:'#ff93c6'},
 rail:{name:'Pinball Rails',tag:'TRAJECTORY',desc:'Wall banks kick the ball inward and upward.',col:'#8aceff'}
};
let audio,volume=true;try{volume=localStorage.getItem('afterbounce-sound')!=='off'}catch{}
let stage=1, score=0, best=0, pegs=[], balls=[], drag=null, fx=[], rings=[], streak=0, chain=0, target=0, burst=0, shots=7, layout, owned={}, shotSplit=false, offers=[], phase='ready', aim=0, time=0, shotAge=0, shake=0, lastTone=-1, pitchHits=0, feedbackAt=0, caught=false;
let px=1,py=1,transform=null,back=null;
let reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
try{best=Number(localStorage.getItem('afterbounce-best'))||0}catch{}
const pad=(n,w=2)=>String(n).padStart(w,'0'),clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function palette(){return stage%3===1?['#1c152b','#100d1d']:stage%3===2?['#20162e','#111224']:['#2a1628','#140e1e']}
function resize(){
 const box=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);
 px=Math.round(box.width*d);py=Math.round(box.height*d); if(!px||!py)return;
 canvas.width=px;canvas.height=py;
 let fit=Math.min(px/W,py/H),x=(px-W*fit)/2,y=(py-H*fit)/2;
 transform={fit,x,y};back=null;
}
new ResizeObserver(resize).observe(canvas);
function renderHud(){
 $('board').textContent=pad(stage);$('targets').textContent=burst+' / '+target;$('shots').textContent=pad(shots);$('score').textContent=pad(score,4);
 $('boardname').textContent=layout.name;
 $('inventory').textContent=Object.keys(owned).length?Object.keys(owned).map(id=>loot[id].name+(owned[id]>1?' ×'+owned[id]:'')).join(' · '):'NO RELICS EQUIPPED';
}
function say(t,dur=1.4){$('feedback').textContent=t;feedbackAt=time+dur}
function unlock(){if(!volume)return;try{audio ||= new (window.AudioContext || window.webkitAudioContext)();if(audio.state!=='running')audio.resume().catch(()=>{})}catch{}}
function tone(f, dur=.16, amp=.095, wave='sine', delay=0){
 if(!volume||audio?.state!=='running')return;
 const t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();o.type=wave;o.frequency.value=f;
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 o.connect(g).connect(audio.destination);o.start(t);o.stop(t+dur+.02);o.onended=()=>{o.disconnect();g.disconnect()};
}
function hitTone(k){
 const scale=[0,3,5,7,10,12,15,17,19,22,24,27,29,31,34],n=scale[Math.min(pitchHits++,scale.length-1)];
 const delay=Math.max(0,Math.min(.064,lastTone+.015-time));lastTone=time+delay;
 let f=277.18*2**(n/12);tone(f,.22,k==='burst'?.12:k==='repeat'?.037:.075,'sine',delay);if(k==='burst')tone(f*2,.17,.036,'triangle',delay);
}
function toggleSound(){
 volume=!volume;$('sound').textContent=volume?'SOUND ON':'SOUND OFF';$('sound').setAttribute('aria-pressed',String(volume));
 try{localStorage.setItem('afterbounce-sound',volume?'on':'off')}catch{}unlock();if(volume)tone(440,.10);
}
$('sound').onclick=toggleSound;
if(!volume){$('sound').textContent='SOUND OFF';$('sound').setAttribute('aria-pressed','false')}
function startBoard(index){
 stage=index;layout=layouts[(stage-1)%layouts.length];
 let arr=layout.rows.flat();
 pegs=arr.map(([x,y],i)=>({x,y,r:layout.burst.includes(i)?10:layout.prism.includes(i)?10:8,kind:layout.burst.includes(i)?'burst':layout.prism.includes(i)?'prism':'normal',flash:0,hit:false}));
 target=Math.min(layout.burst.length,4+stage);burst=0;shots=stage<=3?7:8;phase='ready';balls=[];fx=[];rings=[];caught=false;aim=0;drag=null;streak=0;chain=0;lastTone=-1;back=null;
 $('overlay').hidden=true;$('overlay').replaceChildren();renderHud();say(stage===1?'AIM THROUGH THE ORANGE PEGS':'RELICS ONLINE',3.6);
}
function restart(){owned={};score=0;startBoard(1)}
$('restart').onclick=()=>{unlock();restart()};
function bucket(){
 let level=owned.bucket||0,w=Math.min(190,102+level*25);
 let x=300+Math.sin(time*(level?1.01:.78+Math.min(4,stage)*.11)+stage*.9)*(R-L-w)*.46;
 return {x,w};
}
function spawn(x,y,vx,vy){balls.push({x,y,vx,vy,trail:[],ct:0,age:0,last:null,lastAt:0,nudge:0})}
function launch(){
 if(phase!=='ready'||shots<=0)return;
 drag=null;phase='flight';shots--;streak=0;chain=0;shotAge=0;shotSplit=false;caught=false;lastTone=-1;pitchHits=0;
 spawn(OX,OY+7,Math.sin(aim)*561,Math.cos(aim)*561);
 tone(142,.15,.075,'triangle');impact(OX,OY+12,'#ffcf97',9);renderHud();say('SHOT LIVE',.45);
}
function impact(x,y,col,n=13){
 rings.push({x,y,col,r:3,life:1});if(reduce)n=Math.ceil(n*.45);
 for(let i=0;i<n;i++){
  const a=Math.random()*TAU,v=33+Math.random()*142;
  fx.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.38+Math.random()*.37,col,s:1+Math.random()*3});
 }
 if(fx.length>420)fx.splice(0,fx.length-420);
 if(rings.length>42)rings.splice(0,rings.length-42);
}
function hit(p,b,echo=false){
 if(p.hit)return;
 p.hit=true;p.flash=.44;streak++;chain++;
 const inc=(p.kind==='burst'?120:p.kind==='prism'?80:25)*Math.min(12,chain);
 score+=inc;
 if(p.kind==='burst'){burst++;shake=reduce?0:Math.min(3,1+chain*.23)}
 hitTone(p.kind);impact(p.x,p.y,C[p.kind],p.kind==='burst'?22:10);renderHud();
 if(streak>1)say('×'+streak+' CHAIN  /  +'+inc);
 if(p.kind==='burst'&&owned.split&&!shotSplit&&b&&!echo){
  shotSplit=true;const a=Math.atan2(b.vy,b.vx),speed=Math.max(235,Math.hypot(b.vx,b.vy)*.85);
  for(let n=0;n<Math.min(2,owned.split);n++){const th=a+(n===0?.59:-.59);spawn(b.x+Math.cos(th)*15,b.y+Math.sin(th)*15,Math.cos(th)*speed,Math.sin(th)*speed)}
  tone(678,.19,.049,'triangle');say('SPLIT BALL');
 }
 if(owned.echo&&streak%4===0&&!echo){for(const near of pegs){if(!near.hit&&Math.hypot(near.x-p.x,near.y-p.y)<55+owned.echo*14)hit(near,b,true)}}
}
function onCatch(buk){
 if(!caught){caught=true;shots++;say('CAUGHT!  +1 SHOT',1.35)}else say('DOUBLE CATCH  /  +300');
 score+=300+100*(owned.bucket||0);[392,523,659].forEach((f,i)=>tone(f,.27,.067,'sine',i*.045));impact(buk.x,Y,'#82f7d7',24);renderHud();
}
function finishShot(){
 pegs=pegs.filter(p=>!p.hit);
 if(burst>=target){phase='draft';score+=shots*85;renderHud();openDraft();return}
 if(shots<=0){phase='over';openEnd();return}
 phase='ready';streak=0;renderHud();if(!caught)say('NEXT SHOT READY',.8);
}
function bank(ball,sign){
 ball.vx=Math.abs(ball.vx)*(owned.rail?1.17:.87)*sign;
 if(owned.rail){ball.vy-=Math.min(210,72*(owned.rail+1));if(time-ball.lastAt>.085){tone(185,.11,.055,'triangle');impact(ball.x,ball.y,'#8aceff',8);ball.lastAt=time}}
}
function gravityWell(v,h){
 if(owned.well){
  for(const p of pegs)if(p.kind==='prism'&&!p.hit){
   let dx=p.x-v.x,dy=p.y-v.y,r=Math.hypot(dx,dy),rad=108+owned.well*11;
   if(r>14&&r<rad){let force=(1-r/rad)*(650+owned.well*80);v.vx+=dx/r*force*h;v.vy+=dy/r*force*h}
  }
 }
}
function advance(ball,h,buk){
 ball.age+=h;ball.ct+=h;ball.nudge=Math.max(0,ball.nudge-h);
 gravityWell(ball,h);
 const y0=ball.y,x0=ball.x;
 ball.vy+=510*h;ball.vx*=1-.029*h;let speed=Math.hypot(ball.vx,ball.vy);
 if(speed>720){ball.vx*=720/speed;ball.vy*=720/speed}
 ball.x+=ball.vx*h;ball.y+=ball.vy*h;
 if(ball.x<L+B){ball.x=L+B;bank(ball,1)}else if(ball.x>R-B){ball.x=R-B;bank(ball,-1)}
 if(ball.y<34){ball.y=34;ball.vy=Math.abs(ball.vy)*.9}
 for(const p of pegs){
  let dx=ball.x-p.x,dy=ball.y-p.y,rr=B+p.r,d2=dx*dx+dy*dy;
  if(d2>=rr*rr||p.hit&&p.flash<.18)continue;
  let d=Math.sqrt(d2)||1,nx=dx/d,ny=dy/d,v=ball.vx*nx+ball.vy*ny;
  if(d<.01){nx=0;ny=-1;v=-ball.vy}
  ball.x=p.x+nx*(rr+.14);ball.y=p.y+ny*(rr+.14);
  if(v<0){
   ball.vx-=1.78*v*nx;ball.vy-=1.78*v*ny;
   if(!p.hit){if(p.kind==='prism'&&owned.well){ball.vx+=(-ny)*(ball.vx<0?-1:1)*(106+owned.well*13);ball.vy+=nx*46}
    hit(p,ball);
   }else if(ball.last!==p||time-ball.lastAt>.055){hitTone('repeat');ball.lastAt=time;}
   ball.last=p;
   if(Math.hypot(ball.vx,ball.vy)<72){ball.vx+=nx*65+(ball.x<W/2?18:-18);ball.vy+=44;}
  }
 }
 if(y0<Y&&ball.y>=Y&&ball.vy>0){
  const x=x0+(ball.x-x0)*clamp((Y-y0)/(ball.y-y0||1),0,1);
  if(Math.abs(x-buk.x)<buk.w/2-2){onCatch(buk);return false;}
 }
 if(ball.ct>.021){ball.trail.push([ball.x,ball.y]);if(ball.trail.length>14)ball.trail.shift();ball.ct=0}
 return ball.y<H+12&&ball.age<9;
}
function simulate(dt){
 time+=dt;
 if(feedbackAt&&time>feedbackAt){$('feedback').textContent='';feedbackAt=0}
 for(const p of pegs){if(p.flash>0)p.flash-=dt}
 for(const p of fx){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=180*dt}
 fx=fx.filter(p=>p.life>0);
 for(const r of rings){r.life-=dt*2.85;r.r+=dt*94}rings=rings.filter(r=>r.life>0);
 shake=Math.max(0,shake-dt*22);
 if(phase!=='flight')return;
 shotAge+=dt;const buk=bucket();
 const orig=balls.slice(),active=orig.filter(b=>advance(b,dt,buk));balls=active.concat(balls.slice(orig.length));
 if(!balls.length||shotAge>10){balls=[];finishShot()}
}
function openDraft(){
 offers=stage===1?['split','well','bucket']:stage===2?['echo','rail',owned.split?'well':'split']:Object.keys(loot).sort((a,b)=>(owned[a]||0)-(owned[b]||0)||a.localeCompare(b)).slice(0,3);
 [349,466,587,699].forEach((f,i)=>tone(f,.29,.08,'triangle',i*.075));
 const cards=offers.map((id,i)=>{
  const {name,tag,desc}=loot[id];
  const stack=owned[id]?' · LV '+(owned[id]+1):'';
  return `<button class="relic" data-relic="${id}" data-idx="${i}"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg><small>${i+1} / ${tag}${stack}</small><strong>${name}</strong><span class="desc">${desc}</span></button>`
 }).join('');
 modal('BOARD '+pad(stage)+' CLEARED','CHOOSE A RELIC','Your pick changes the next board. Relics stack.',`<div class="draft">${cards}</div>`);
 for(const b of $('overlay').querySelectorAll('.relic')){
  b.onclick=()=>choose(Number(b.dataset.idx));
  let point;
  b.onpointerdown=e=>{if(e.pointerType==='touch')point=[e.pointerId,e.clientX,e.clientY]};
  b.onpointercancel=()=>{point=null};
  b.onpointerup=e=>{if(point?.[0]===e.pointerId&&Math.hypot(e.clientX-point[1],e.clientY-point[2])<=10){e.preventDefault();point=null;choose(Number(b.dataset.idx))}else point=null};
 }
}
function choose(i){
 const id=offers[i];if(phase!=='draft'||!id)return;
 unlock();owned[id]=(owned[id]||0)+1;startBoard(stage+1);tone(554,.17,.072,'triangle');canvas.focus({preventScroll:true});
}
function modal(kicker,heading,line,body){
 const el=$('overlay');el.innerHTML=`<div class="modal"><div class="kicker">${kicker}</div><h2>${heading}</h2><p>${line}</p>${body}</div>`;
 el.hidden=false;el.querySelector('button')?.focus({preventScroll:true});
}
function openEnd(){
 if(score>best){best=score;try{localStorage.setItem('afterbounce-best',String(best))}catch{}}
 modal('OUT OF SHOTS','LAST BOUNCE','Board '+stage+' · '+score+' points · Best '+best,'<button class="action">RETRY RUN</button>');
 $('overlay').querySelector('button').onclick=()=>{unlock();restart();canvas.focus({preventScroll:true})};
 tone(129,.27,.12,'triangle');
}
function setAim(e){
 if(!transform)return;
 const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.x)/rect.width*px,y=(e.clientY-rect.y)/rect.height*py;
 let gx=(x-transform.x)/transform.fit,gy=(y-transform.y)/transform.fit;
 aim=clamp(Math.atan2(gx-OX,Math.max(24,gy-OY)),-1.19,1.19);
}
canvas.addEventListener('pointerdown',e=>{
 if(phase!=='ready'||drag!==null||e.button!==0)return;
 e.preventDefault();canvas.focus({preventScroll:true});unlock();canvas.setPointerCapture(e.pointerId);drag=e.pointerId;setAim(e);
});
canvas.addEventListener('pointermove',e=>{if(phase==='ready'&&(e.pointerId===drag||drag===null&&e.pointerType==='mouse'))setAim(e)});
canvas.addEventListener('pointerup',e=>{if(e.pointerId===drag){e.preventDefault();setAim(e);launch()}});
for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(e.pointerId===drag)drag=null});
document.addEventListener('keydown',e=>{
 if(phase==='draft'&&['1','2','3'].includes(e.key)){e.preventDefault();choose(Number(e.key)-1);return}
 if(e.target!==canvas)return;
 if(phase==='ready'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();aim=clamp(aim+(e.key==='ArrowLeft'?-.045:.045),-1.19,1.19)}
 if(e.code==='Space'&&phase==='ready'){e.preventDefault();unlock();launch()}
});
function buildBackground(){
 const b=document.createElement('canvas');b.width=W;b.height=H;
 const g=b.getContext('2d'),p=palette(),q=g.createLinearGradient(0,0,W,H);q.addColorStop(0,p[0]);q.addColorStop(1,p[1]);g.fillStyle=q;g.fillRect(0,0,W,H);
 g.strokeStyle='#3c2b4a99'; g.lineWidth=1;g.beginPath();
 for(let x=24;x<=R;x+=24){g.moveTo(x,28);g.lineTo(x,H-15)}
 for(let y=30;y<H-14;y+=24){g.moveTo(L,y);g.lineTo(R,y)}
 g.stroke();g.strokeStyle='#64507a66';g.setLineDash([4,5]);g.beginPath();g.moveTo(L,Y);g.lineTo(R,Y);g.stroke();g.setLineDash([]);
 g.strokeStyle='#c781bd83';g.lineWidth=1.25;g.beginPath();g.moveTo(L,80);g.lineTo(L,H-13);g.moveTo(R,80);g.lineTo(R,H-13);g.stroke();
 g.fillStyle='#8d769799';g.font='9px monospace';g.fillText('CATCH LINE',L+6,Y+12);g.textAlign='right';g.fillText('CLEAR THE BURST PEGS',R-7,H-17);return b;
}
function round(x,y,r){c.beginPath();c.arc(x,y,r,0,TAU)}
function aimLine(){
 let x=OX,y=OY+7,vx=Math.sin(aim)*561,vy=Math.cos(aim)*561;
 for(let n=0;n<105;n++){
  if(owned.well){const v={x,y,vx,vy};gravityWell(v,DT);vx=v.vx;vy=v.vy}
  vy+=510*DT;vx*=1-.029*DT;const speed=Math.hypot(vx,vy);
  if(speed>720){vx*=720/speed;vy*=720/speed}
  x+=vx*DT;y+=vy*DT;
  if(x<L+B){x=L+B;vx=Math.abs(vx)*(owned.rail?1.17:.87);if(owned.rail)vy-=Math.min(210,72*(owned.rail+1))}
  else if(x>R-B){x=R-B;vx=-Math.abs(vx)*(owned.rail?1.17:.87);if(owned.rail)vy-=Math.min(210,72*(owned.rail+1))}
  const hitPeg=pegs.find(p=>!p.hit&&(p.x-x)**2+(p.y-y)**2<(p.r+B)**2);
  if(hitPeg){c.strokeStyle='#fff3c5';c.lineWidth=1.3;round(hitPeg.x,hitPeg.y,hitPeg.r+6);c.stroke();break}
  if(y>Y)break;
  if(n%3===0){c.fillStyle='rgba(255, 235, 193, '+(drag===null?.55:.86)*(1-n/115)+')';round(x,y,n%9===0?2.35:1.6);c.fill()}
 }
}
function peg(p){
 if(p.hit&&p.flash<=0)return;
 const col=C[p.kind];
 c.globalAlpha=p.hit?Math.min(1,p.flash*3.8):1;
 if(p.kind==='prism'&&owned.well){
  c.strokeStyle='#b08cf963';c.lineWidth=1.4;c.beginPath();c.ellipse(p.x,p.y,p.r+8,p.r+4,time*1.45+p.x,0,TAU);c.stroke();
  c.strokeStyle='#7bf8ed48';round(p.x,p.y,p.r+14+Math.sin(time*3+p.x)*2);c.stroke();
 }
 c.shadowBlur=10;c.shadowColor=col;c.fillStyle=col;round(p.x,p.y,p.r*.68);c.fill();c.shadowBlur=0;
 c.strokeStyle=col;c.lineWidth=p.kind==='burst'?2:1.3;round(p.x,p.y,p.r+1);c.stroke();
 c.fillStyle='#fff1d4';round(p.x-1.5,p.y-1.5,p.kind==='burst'?2.7:1.8);c.fill();
 if(p.kind==='burst'){c.strokeStyle='#ffcf8d65';c.lineWidth=1;round(p.x,p.y,p.r+4);c.stroke()}
 c.globalAlpha=1;
}
function draw(){
 if(!transform)return;
 if(!back)back=buildBackground();
 c.setTransform(1,0,0,1,0,0);c.fillStyle=palette()[1];c.fillRect(0,0,px,py);
 const {x,y,fit}=transform,dx=shake&&!reduce?Math.sin(time*115)*shake:0;
 c.setTransform(fit,0,0,fit,x+dx,y);c.drawImage(back,0,0);
 if(phase==='ready')aimLine();
 for(const p of pegs)peg(p);
 // Chrome line follows the launcher angle so the aim stays visible even while firing.
 c.save();c.translate(OX,OY);c.rotate(-aim);c.shadowColor='#ff9cd5';c.shadowBlur=9;c.lineWidth=2;c.strokeStyle='#ffbece';c.fillStyle='#3a203a';
 c.beginPath();c.roundRect(-13,-20,26,32,8);c.fill();c.stroke();c.fillStyle='#ffe9c0';c.fillRect(-4,-13,8,20);c.restore();
 c.shadowBlur=0;
 let k=bucket();
 c.save();c.translate(k.x,Y);c.shadowBlur=12;c.shadowColor='#81f6df';c.strokeStyle='#81f6df';c.lineWidth=2.5;
 c.beginPath();c.moveTo(-k.w/2,-1);c.lineTo(-k.w*.42,16);c.lineTo(k.w*.42,16);c.lineTo(k.w/2,-1);c.stroke();
 c.shadowBlur=0;c.strokeStyle='#7affd740';c.setLineDash([4,4]);c.beginPath();c.moveTo(-k.w*.43,4);c.lineTo(k.w*.43,4);c.stroke();c.restore();
 for(const b of balls){
  for(let i=0;i<b.trail.length;i++){const [x,y]=b.trail[i];c.globalAlpha=(i+1)/b.trail.length*.42;c.fillStyle='#ff94db';round(x,y,1+i*.34);c.fill()}
  c.globalAlpha=1;c.shadowBlur=18;c.shadowColor='#ffb8d9';c.fillStyle='#fff4df';round(b.x,b.y,B*.81);c.fill();c.shadowBlur=0;
 }
 for(const r of rings){c.globalAlpha=r.life*.86;c.strokeStyle=r.col;c.lineWidth=1.5;round(r.x,r.y,r.r);c.stroke()}
 for(const p of fx){c.globalAlpha=Math.min(1,p.life*2);c.fillStyle=p.col;c.fillRect(p.x,p.y,p.s,p.s)}
 c.globalAlpha=1;
}
let prev=0,carry=0;function loop(t){
 if(!prev)prev=t;carry=Math.min(.044,carry+(t-prev)*.001);prev=t;
 while(carry>=DT){simulate(DT);carry-=DT}
 draw();requestAnimationFrame(loop);
}
window.__afterbounceSnapshot=()=>({stage,score,burst,target,shots,phase,aim,streak,owned:{...owned},bucket:bucket(),boardSize:[W,H],transform:transform?{x:transform.x/px,y:transform.y/py,w:W*transform.fit/px,h:H*transform.fit/py}:null,pegs:pegs.filter(p=>!p.hit).map(({x,y,r,kind})=>({x,y,r,kind})),balls:balls.map(({x,y,vx,vy})=>({x,y,vx,vy}))});
startBoard(1);requestAnimationFrame(loop);
