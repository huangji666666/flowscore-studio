// All animation is sampled from score time, including scrubbing and frame-by-frame export.
const reducedScoreMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function renderDeterministicPointFX(c,x,y,t,duration,seed,scale,color,mode) {
 if(mode==='off' || reducedScoreMotion.matches || t < -.16 || t > .36) return;
 c.save(); c.translate(x,y); c.scale(scale,scale); c.strokeStyle=color; c.lineCap='round';
 if(t<0 && (mode==='condense'||mode==='combo_cinema')) {
  const u=1+t/.16;
  c.globalAlpha=.38*u; c.lineWidth=1.5;
  for(const side of [-1,1]) {c.beginPath();c.arc(0,0,12+10*(1-u),side*Math.PI/2-.5,side*Math.PI/2+.5);c.stroke();}
 } else if(t>=0) {
  const u=Math.min(1,t/.33), tail=1-u;
  c.globalAlpha=.72*tail*tail; c.lineWidth=1+tail;
  if(mode==='shatter'||mode==='combo_cinema') {
   for(let i=0;i<4;i++){const a=seed*.31+i*Math.PI/2, r=10+14*u;c.beginPath();c.moveTo(Math.cos(a)*r,Math.sin(a)*r);c.lineTo(Math.cos(a)*(r+5*tail),Math.sin(a)*(r+5*tail));c.stroke();}
  }
  if(mode!=='shatter') {c.beginPath();c.arc(0,0,9+17*(1-tail*tail),0,Math.PI*2);c.stroke();}
  if(mode==='glow'||mode==='combo_cinema'){c.globalAlpha=.16*tail;c.fillStyle=color;c.beginPath();c.arc(0,0,12+8*u,0,Math.PI*2);c.fill();}
 }
 c.restore();
}

const kitPads = [
 {id:'crash',label:'吊镲',x:18,y:26,r:15,cym:true}, {id:'splash',label:'水镲',x:49,y:17,r:10,cym:true},
 {id:'ride',label:'叮叮镲',x:81,y:27,r:16,cym:true}, {id:'tom1',label:'高嗵',x:35,y:41,r:11},
 {id:'tom2',label:'中嗵',x:61,y:42,r:12}, {id:'hihat',label:'踩镲',x:14,y:54,r:11,cym:true},
 {id:'tom3',label:'落地嗵',x:83,y:62,r:13}, {id:'snare',label:'军鼓',x:33,y:66,r:14},
 {id:'kick',label:'底鼓',x:58,y:76,r:15}
];
function padFamily(role) {
 return ({snare_ghost:'snare',hihat_open:'hihat',china:'crash'})[role] || role;
}
function drumAttacks(ev) {
 if(ev.isRestEvent)return [];
 const notes=(ev.notes||[]).filter(n=>n.drumRole);
 if(notes.length) return notes.filter(n=>!n.isRest&&!n.isTiedDest).map(n=>({role:n.drumRole,weak:n.ghost||n.drumRole==='snare_ghost'}));
 return (ev.drumVoices||[]).map(role=>({role,weak:role==='snare_ghost'}));
}
function drawStandingDrumPadCard(c,score,m,index,x,y,w,h,main,beat,time,pal,scale,alpha) {
 const lanes=resolveActiveStandingVisualizerKind(score)==='drum_lanes';
 const beats=getMeasureEffectiveBeats(m,score),sec=getSecPerBeat(score),start=getMeasureStartBeat(score,index)*sec;
 const hits=(m.events||[]).flatMap(ev=>drumAttacks(ev).map(n=>({...n,beat:ev.beat,accent:ev.accent||ev.dyn==='ff'})));
 const dark=['screen-black','midnight-gold','alpha-light'].includes(state.theme);
 const ink=pal.ink, blue=dark?'#65b9ff':'#0071e3',gold=dark?'#ffd682':'#a56311';
 const dim=Math.min(w,h), k=dim/108, motion=state.standingFxMode!=='off'&&!reducedScoreMotion.matches;
 c.save(); c.translate(x+(w-108*k)/2,y+(h-108*k)/2);c.scale(k,k);
 c.lineJoin='round';c.lineCap='round';c.textBaseline='middle';
 if(!alpha){c.fillStyle=dark?'#1d2025':'#f7f8fa';c.beginPath();c.roundRect(0,0,108,108,5);c.fill();}
 c.fillStyle=ink;c.font='650 4px Inter, sans-serif';c.textAlign='left';c.fillText(`第 ${m.bar} 小节`,4,5);
 c.textAlign='right';c.font='500 3.4px Inter, sans-serif';c.fillText(lanes?'鼓点轨迹':'俯视鼓组',104,5);
 if(lanes){
  const slots=kitPads;
  const step=96/slots.length,baseline=88,travel=70,span=Math.min(4,Math.max(1,beats));
  c.strokeStyle=pal.staffLine;c.lineWidth=.36;
  slots.forEach((p,i)=>{const cx=6+step*(i+.5);c.beginPath();c.moveTo(cx,14);c.lineTo(cx,baseline);c.stroke();c.fillStyle=ink;c.textAlign='center';c.font='550 3.6px Inter,sans-serif';c.fillText(p.label,cx,95,step-1);});
  c.strokeStyle=blue;c.lineWidth=.8;c.beginPath();c.moveTo(5,baseline);c.lineTo(103,baseline);c.stroke();
  let offset=0;
  for(let row=index;row<score.measures.length&&offset-beat<=span;row++){
   const bar=score.measures[row];
   for(const e of bar.events||[]){const d=offset+e.beat-beat;if(d<-.15||d>span)continue;
    for(const n of drumAttacks(e)){const lane=slots.findIndex(p=>p.id===padFamily(n.role));if(lane<0)continue;
     const cx=6+step*(lane+.5),cy=baseline-d*travel/span,r=Math.min(3.1,step*.28)*(n.weak?.68:1);
     c.fillStyle=slots[lane].cym?gold:blue;c.beginPath();c.roundRect(cx-r,cy-r*.55,r*2,r*1.1,r*.5);c.fill();
     if(motion&&d<=0)renderDeterministicPointFX(c,cx,baseline,-d*sec,.2,lane,.22,blue,state.standingFxMode);
    }
   }offset+=getMeasureEffectiveBeats(bar,score);
  }
 } else {
  for(const [i,p] of kitPads.entries()){
   const played=hits.filter(hit=>padFamily(hit.role)===p.id),hit=played.filter(hit=>start+hit.beat*sec<=time+.0001).at(-1);
   const t=main&&hit?time-start-hit.beat*sec:Infinity;
   const force=hit?.weak?.42:hit?.accent?1.15:.88,life=p.cym?.32:.22,energy=t>=0&&t<life?force*Math.exp(-t*12):0;
   const px=4+p.x,py=7+p.y*.92, radius=p.r*.94, color=p.cym?gold:blue;
   c.save();c.translate(px,py);
   if(motion&&energy){const swing=Math.sin(t*43)*energy;if(p.cym)c.rotate(swing*.13);else c.scale(1+.05*energy,1-.08*energy);}
   const ry=radius*(p.cym?.67:.80);
   const ellipse=(rx,ey,dy,fill,stroke,width)=>{c.beginPath();c.ellipse(0,dy,rx,ey,0,0,2*Math.PI);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}};
   const surface=c.createLinearGradient(-radius,-ry,radius,ry);
   if(p.cym){surface.addColorStop(0,dark?'#d7b978':'#f0d8a3');surface.addColorStop(.44,'#fff0c9');surface.addColorStop(1,'#b79657');}
   else {surface.addColorStop(0,dark?'#4c5967':'#ffffff');surface.addColorStop(1,dark?'#243341':'#d6e0eb');}
   ellipse(radius,ry,1.3,p.cym?'#8d7547':'#526473',null,0);
   ellipse(radius,ry,0,surface,energy?color:(p.cym?'#ad8d53':'#7f909e'),energy?1:.45);
   for(const f of p.cym?[.83,.73,.59,.36]:[.86])ellipse(radius*f,ry*f,0,null,p.cym?'#ac915d':'#9aaabb',.25);
   if(p.cym)ellipse(radius*.13,ry*.13,-ry*.25,'#655941',null,0);
   else for(let j=0;j<6;j++){const a=j*Math.PI/3;c.fillStyle='#778b9a';c.fillRect(radius*.94*Math.cos(a)-.4,ry*.93*Math.sin(a)-.4,.8,.8);}
   if(energy){c.globalAlpha=.32*energy;ellipse(radius*.8,ry*.8,0,color,null,0);c.globalAlpha=1;
    if(motion)renderDeterministicPointFX(c,0,0,t,life,i,.36*force,color,state.standingFxMode);}
   c.font='650 3.65px Inter,sans-serif';c.textAlign='center';c.fillStyle=p.cym?'#4d3e24':ink;c.fillText(p.label,0,p.cym?ry*.40:0);c.restore();
  }
 }
 const steps=Math.max(1,Math.min(48,Math.round(beats*4))),pitch=98/steps,cur=Math.min(steps-1,Math.max(0,Math.floor(beat*4)));
 for(let j=0;j<steps;j++){const on=hits.some(n=>Math.round(n.beat*4)===j);c.fillStyle=j===cur&&main?blue:on?ink:pal.staffLine;c.fillRect(5+j*pitch,102,Math.max(.45,pitch-.65),on?1.45:.78);}
 c.restore();
}
