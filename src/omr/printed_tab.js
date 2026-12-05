// Refine clean, printed staff/TAB pairs at source resolution. Coordinate boxes still refer to the whole page.
const tabGlyphTemplates = new Map();
// Thin, engraved rules can disappear when a full page is reduced vertically.
// Sample columns at native Y resolution and require complete, aligned 5+6 systems.
function printedPairedSystems(image, workWidth, toWorkY) {
 const width=image.naturalWidth||image.width, height=image.naturalHeight||image.height;
 if(width<workWidth*1.4) return [];
 const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
 const sampleWidth=320, lines=[];
 canvas.width=sampleWidth;canvas.height=Math.min(384,height);
 ctx.imageSmoothingEnabled=false;
 let band;
 try {
  for(let y0=0;y0<height;y0+=canvas.height){
   const h=Math.min(canvas.height,height-y0);
   ctx.fillStyle='#fff';ctx.fillRect(0,0,sampleWidth,h);
   ctx.drawImage(image,0,y0,width,h,0,0,sampleWidth,h);
   const pixels=ctx.getImageData(0,0,sampleWidth,h).data;
   for(let y=0;y<h;y++){
    let count=0,left=sampleWidth,right=-1;
    for(let x=0;x<sampleWidth;x++)if(pixels[(y*sampleWidth+x)*4]<175){count++;left=Math.min(left,x);right=x;}
    if(count>=sampleWidth*.10 && count>=(right-left+1)*.64){
     if(!band)band={first:y0+y};
     if(!band.count||count>band.count)Object.assign(band,{y:y0+y,count,left,right});
    } else if(band){if(y0+y-band.first<=Math.max(4,width*.0018))lines.push(band);band=null;}
   }
  }
  const groups=[];
  for(let i=0;i+4<lines.length;i++){
   const first=lines[i],second=lines[i+1],gap=second.y-first.y;
   if(gap<5||gap>width*.035)continue;
   const points=[first];
   for(let j=i+1;j<lines.length;j++){
    const p=lines[j],error=p.y-first.y-gap*points.length;
    if(error>Math.max(3,gap*.16))break;
    if(Math.abs(error)<=Math.max(3,gap*.16)&&Math.abs(p.left-first.left)<=8&&Math.abs(p.right-first.right)<=8)points.push(p);
   }
   if(points.length!==5&&points.length!==6)continue;
   groups.push(points);i=lines.indexOf(points.at(-1));
  }
  if(!groups.length||groups.length%2)return [];
  const result=[];
  const asStaff=points=>{
   const ys=points.map(p=>Math.round(toWorkY(p.y/height)));
   const median=key=>points.map(p=>p[key]).sort((a,b)=>a-b)[2];
   return {lines:ys,nLines:ys.length,gap:(ys.at(-1)-ys[0])/(ys.length-1),xLeft:Math.round(median('left')*workWidth/sampleWidth),xRight:Math.round((median('right')+.5)*workWidth/sampleWidth)};
  };
  for(let i=0;i<groups.length;i+=2){
   const five=groups[i],six=groups[i+1],tabGap=(six.at(-1).y-six[0].y)/5;
   if(five.length!==5||six.length!==6||six[0].y-five[4].y>tabGap*12)return [];
   const staff5=asStaff(five),tab6=asStaff(six);
   if(Math.abs(staff5.xLeft-tab6.xLeft)>tab6.gap || Math.abs(staff5.xRight-tab6.xRight)>tab6.gap)return [];
   // A GP barline crosses both staves at the same X. Beat stems only cross one.
   const sections=[five,six].flatMap(staff=>staff.slice(1).map((line,j)=>Math.round((line.y+staff[j].y)/2)));
   canvas.width=width;canvas.height=sections.length;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,width,sections.length);
   sections.forEach((y,j)=>ctx.drawImage(image,0,y,width,1,0,j,width,1));
   const pixels=ctx.getImageData(0,0,width,sections.length).data;
   const stops=[];let start=-1;
   for(let x=0;x<=width;x++){
    let ink=0;if(x<width)for(let j=0;j<sections.length;j++)ink+=pixels[(j*width+x)*4]<175;
    if(ink===sections.length&&start<0)start=x;
    if(ink<sections.length&&start>=0){stops.push((start+x-1)/2);start=-1;}
   }
   const scale=workWidth/width;
   const cuts=stops.map(x=>Math.round(x*scale)).filter(x=>x>tab6.xLeft+tab6.gap*2&&x<tab6.xRight-tab6.gap*1.2);
   const interior=cuts.filter((x,j)=>!j||x-cuts[j-1]>tab6.gap);
   result.push({kind:'coupled_5_6',staff5,tab6,xLeft:tab6.xLeft,xRight:tab6.xRight,nativeCuts:[tab6.xLeft,...interior,tab6.xRight]});
  }
  return result;
 } finally {canvas.width=canvas.height=0;}
}
function refineRegularDrumGroove(scan,image){
 const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
 for(const m of scan.measures){
  const box=m.origBox;if(!box?.s5Y1||m.multiRestBars)continue;
  const gap=(box.s5Y1-box.s5Y0)*ih/4;if(gap<6)continue;
  const x0=Math.round(box.innerX0*iw),w=Math.floor((box.x1-box.innerX0)*iw-gap*.35);
  const y0=Math.max(0,Math.round(box.s5Y0*ih-gap*1.3)),h=Math.ceil(gap*6.5);if(w<gap*10)continue;
  canvas.width=w;canvas.height=h;c.drawImage(image,x0,y0,w,h,0,0,w,h);
  const data=c.getImageData(0,0,w,h).data;
  const ink=(x,y)=>data[(Math.round(y)*w+Math.round(x))*4]<155;
  let best=0,top=0;for(let y=0;y<gap*1.9;y++){let count=0;for(let x=1;x<w;x+=2)if(ink(x,y))count++;if(count>best){best=count;top=y;}}
  if(best<w*.25)continue;
  const centers=[];let start=-1;
  for(let x=0;x<=w;x++){
   let weight=0;if(x<w)for(let y=Math.round(top-gap*.82);y<=Math.round(top-gap*.22);y++)weight+=ink(x,y);
   if(weight>0 && start<0)start=x;
   if(!weight&&start>=0){if(x-start>=gap*.62 && x-start<=gap*1.8)centers.push((start+x-1)/2);start=-1;}
  }
  if(centers.length!==8)continue;
  const step=(centers[7]-centers[0])/7;if(step<gap*1.5||centers.some((x,i)=>Math.abs(x-centers[0]-i*step)>step*.28))continue;
  const head=(x,line)=>{let solid=0;
   for(let dx=Math.round(-gap*.08);dx<=Math.round(gap*.58);dx++){
    let col=0;for(let dy=-2;dy<=2;dy++)col+=ink(x+dx,top+line*gap+dy*gap*.09);
    if(col>=4)solid++;
   }return solid>=gap*.35;
  };
  // Preserve beats containing unfamiliar articulations. Apply this reading only to regular three-piece patterns.
  if(m.events.some(e=>e.notes?.some(n=>n.drumRole&&!['hihat','kick','snare','snare_ghost'].includes(n.drumRole))))continue;
  const beats=centers.map((x,i)=>{
   const notes=[{str:2,fret:0,drumRole:'hihat',isDead:true,step:9}];
   if(head(x,1.5))notes.push({str:5,fret:1,drumRole:'snare',step:5});
   if(head(x,3.5))notes.push({str:6,fret:0,drumRole:'kick',step:1});
   return {beat:i/2,dur:.5,normX:(x0+x)/iw,notes,drumVoices:notes.map(n=>n.drumRole)};
  });
  if(beats.filter(e=>e.notes.length>1).length>=2){m.events=beats;m.leadingRestBeats=0;}
 }
}
function inkShape(context,x,y,w,h) {
 const pixels=context.getImageData(x,y,w,h).data;
 let left=w,top=h,right=-1,bottom=-1;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(pixels[(j*w+i)*4]<150){left=Math.min(left,i);right=Math.max(right,i);top=Math.min(top,j);bottom=Math.max(bottom,j);}
 if(right<left)return null;
 const width=right-left+1,height=bottom-top+1,grid=new Float32Array(16*22);
 for(let j=0;j<22;j++)for(let i=0;i<16;i++){
  const ix=left+Math.floor((i+.5)*width/16),iy=top+Math.floor((j+.5)*height/22);
  grid[j*16+i]=(255-pixels[(iy*w+ix)*4])/255;
 }
 return {grid,aspect:width/height,height,width};
}
function matchPrintedGlyph(shape,labels) {
 let winner='',loss=Infinity;
 for(const text of labels){
  if(!tabGlyphTemplates.has(text)){
   const canvas=document.createElement('canvas');canvas.width=300;canvas.height=48;
   const c=canvas.getContext('2d',{willReadFrequently:true});
   tabGlyphTemplates.set(text,['Arial','Times New Roman'].map(font=>{
    c.fillStyle='white';c.fillRect(0,0,300,48);c.fillStyle='black';c.font=`32px "${font}"`;c.fillText(text,2,36);
    return inkShape(c,0,0,Math.ceil(c.measureText(text).width)+5,48);
   }));
  }
  for(const sample of tabGlyphTemplates.get(text)){
   const penalty=Math.abs(Math.log(shape.aspect/sample.aspect))*.20;
   if(penalty>=loss)continue;
   let diff=0;for(let j=0;j<shape.grid.length;j++)diff+=Math.abs(shape.grid[j]-sample.grid[j]);
   const score=penalty+diff/shape.grid.length;if(score<loss){loss=score;winner=text;}
  }
 }
 if(loss>.22 && typeof OmrTemplateEngine!=='undefined' && OmrTemplateEngine && OmrTemplateEngine.ensureLoaded()){
  const bankHit=OmrTemplateEngine.classifyPatch(shape.grid,16,22,labels);
  if(bankHit && bankHit.confidence>.72 && labels.includes(bankHit.label)){
   const nccLoss=Math.max(.08,1-bankHit.confidence);
   if(nccLoss<loss){winner=bankHit.label;loss=nccLoss;}
  }
 }
 return {text:winner,loss};
}
function readPrintedTuning(image, box, canvas, ctx) {
 const labels = { 'Dropped C':'dropc', 'Drop C':'dropc', 'Open G6':'open_g6', 'Dropped D':'dropd', 'Drop D':'dropd', 'Standard tuning':'standard' };
 const iw=image.naturalWidth||image.width, ih=image.naturalHeight||image.height;
 const gap=(box.s5Y1-box.s5Y0)*ih/4;
 const x=Math.max(0,Math.round(box.x0*iw-gap*.4)),w=Math.min(iw-x,Math.ceil(gap*12));
 const bottom=Math.round(box.s5Y0*ih-gap*3),top=Math.max(0,bottom-Math.round(gap*24));
 if(w<1||bottom<=top)return;
 canvas.width=w;canvas.height=bottom-top;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,w,bottom-top);ctx.drawImage(image,x,top,w,bottom-top,0,0,w,bottom-top);
 const pixels=ctx.getImageData(0,0,w,bottom-top).data;
 let start=-1;
 for(let y=0;y<=bottom-top;y++){
  let hits=0;if(y<bottom-top)for(let j=0;j<w;j++)hits+=pixels[(y*w+j)*4]<150;
  if(hits>=2&&start<0)start=y;
  if(hits>=2||start<0)continue;
  const height=y-start;
  if(height>=gap*.65&&height<=gap*1.9){
   const shape=inkShape(ctx,0,start,w,height);
   if(shape?.aspect>=2.5&&shape.aspect<=12){
    const match=matchPrintedGlyph(shape,Object.keys(labels));
    if(match.loss<.185)return labels[match.text];
   }
  }
  start=-1;
 }
}

// Read a rhythm only when a stem can be located at every TAB onset and the
// resulting voice fills the measure. Width is limited to the current measure.
function readPrintedStaffRhythm(image, box, columns, target, canvas, ctx) {
 const iw=image.naturalWidth||image.width, ih=image.naturalHeight||image.height;
 const gap=(box.s5Y1-box.s5Y0)*ih/4;
 const left=Math.floor(box.x0*iw),right=Math.ceil(box.x1*iw),top=Math.max(0,Math.floor(box.s5Y0*ih-4.5*gap));
 const bottom=Math.min(ih,Math.ceil(box.s5Y1*ih+5*gap),Math.floor(box.tabY0*ih-gap));
 const w=right-left,h=bottom-top;
 if(gap<8||w<1||h<1||columns.length<2)return null;
 canvas.width=w;canvas.height=h;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,left,top,w,h,0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h).data;
 const ink=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&pixels[(y*w+x)*4]<155;
 const count=(x,y,dx,dy)=>{
  let hits=0;for(let i=0;i<dy;i++)for(let j=0;j<dx;j++)hits+=ink(x+j,y+i);
  return hits/(dx*dy);
 };
 const stems=[];
 for(let x=1;x<w-1;x++){
  let first=-1;
  for(let y=0;y<=h;y++){
   if(ink(x,y)){if(first<0)first=y;continue;}
   if(first<0)continue;
   const last=y-1;
   if(last-first>=gap*2.3){
    const prev=stems.at(-1);
    if(prev&&x-prev.x<=2&&Math.abs(first-prev.first)<=gap*.35&&Math.abs(last-prev.last)<=gap*.35){
     if(last-first>prev.last-prev.first)Object.assign(prev,{first,last});
    }else stems.push({x,first,last});
   }
   first=-1;
  }
 }
 const boxW=Math.max(2,Math.round(gap*.72)),boxH=Math.max(2,Math.round(gap*.58));
 const chosen=new Set(),durs=[];
 for(const col of columns){
  let best=null;
  for(const stem of stems){
   const center=col.x-left;
   if(chosen.has(stem)||Math.abs(stem.x-center)>gap*.95)continue;
   const up=stem.x>center;
   const headX=stem.x+Math.round(gap*(up?-.55:.55));
   for(let offset=-.85;offset<=.85;offset+=.20){
    const headY=Math.round((up?stem.last:stem.first)+offset*gap);
    const density=count(headX-(boxW>>1),headY-(boxH>>1),boxW,boxH);
    const score=density-Math.abs(headX-center)/gap*.48-Math.abs(offset)*.09;
    if(density>.24&&(!best||score>best.score))best={stem,up,headX,headY,density,score};
   }
  }
  if(!best)return null;
  const {stem,up,headX,headY,density}=best;
  chosen.add(stem);
  const sign=up?1:-1,tip=up?stem.first:stem.last;
  let beams=0;
  for(const dir of [-1,1]){
   let countBands=0,run=0;
   const a=Math.round(stem.x+dir*gap*.40),b=Math.round(stem.x+dir*gap*.79);
   for(let i=-Math.round(gap*.22);i<=gap*1.27;i++){
    if(count(Math.min(a,b),tip+sign*i,Math.abs(b-a)+1,1)>=.72){run++;continue;}
    if(run>=gap*.16)countBands++;
    run=0;
   }
   if(run>=gap*.16)countBands++;
   beams=Math.max(beams,countBands);
  }
  let duration=beams?1/2**beams:(density>=.61?1:2);
  const r=Math.max(1,Math.round(gap*.14));
  for(let dx=Math.round(gap*1.20);dx<=gap*2.35;dx++){
   const x=headX+dx;
   if(count(x-r,headY-r,r*2+1,r*2+1)>.56&&count(x-r,headY+2*r,r*2+1,r*2)<.28&&count(x-r,headY-4*r,r*2+1,r*2)<.28){duration*=1.5;break;}
  }
  durs.push(duration);
 }
 if(Math.abs(durs.reduce((a,b)=>a+b,0)-target)<.001)return {durs,exact:true};
 // In dense double-beamed runs a lower voice can hide an upper beam. Use
 // the sixteenth grid only with repeated optical and spatial confirmation.
 if(columns.length<target*3.5||columns.length>target*4+1||durs.filter(d=>d<=.25).length<columns.length*.54)return null;
 const widths=columns.slice(1).map((col,i)=>col.x-columns[i].x);
 const typical=[...widths].sort((a,b)=>a-b)[Math.floor(widths.length/2)];
 if(widths.filter(w=>w>=typical*.78&&w<=typical*1.22).length<widths.length*.7||widths.some(w=>w>typical*1.65))return null;
 const narrow=widths.map(w=>w<typical*.68);
 const grid=widths.map((_,i)=>narrow[i]&&(narrow[i-1]||narrow[i+1])?.125:.25);
 const last=target-grid.reduce((a,b)=>a+b,0);
 if(last<.125||last>.5)return null;
 return {durs:[...grid,last],exact:false};
}
function refinePrintedTab(scan,image){
 const iw=image.naturalWidth||image.width, ih=image.naturalHeight||image.height;
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
 const digits='0123456789()<>X'.split('');
 let lastRow=null,rowTop=0,rowGap=0;
 for(const m of scan.measures){
  const box=m.origBox;if(!box?.tabY1||!box.s5Y0)continue;
  let space=(box.tabY1-box.tabY0)*ih/5;
  if(space<18||space>150)continue;
  const rowStart=m.row!==lastRow;lastRow=m.row;
  if(rowStart){
   rowTop=box.tabY0*ih;rowGap=space;
   const top=Math.max(0,Math.floor(rowTop-2.2*space)),bottom=Math.min(ih,Math.ceil(rowTop+7.4*space));
   canvas.width=360;canvas.height=bottom-top;c.drawImage(image,0,top,iw,bottom-top,0,0,360,bottom-top);
   const pixels=c.getImageData(0,0,360,bottom-top).data,lines=[];let lo=-1;
   for(let yy=0;yy<=bottom-top;yy++){
    let dark=0;if(yy<bottom-top)for(let xx=0;xx<360;xx++)if(pixels[(yy*360+xx)*4]<185)dark++;
    if(dark>60&&lo<0)lo=yy;
    if(dark<=60&&lo>=0){lines.push(top+(lo+yy-1)/2);lo=-1;}
   }
   let best=Infinity;for(let i=0;i+5<lines.length;i++){
    const step=(lines[i+5]-lines[i])/5;if(step<space*.75||step>space*1.25)continue;
    const err=Math.max(...lines.slice(i,i+6).map((v,j)=>Math.abs(v-lines[i]-step*j)))/space;
    if(err<.12&&err<best){best=err;rowGap=step;rowTop=lines[i];}
   }
  }
  space=rowGap;
  box.tabY0=rowTop/ih;box.tabY1=(rowTop+5*space)/ih;
  const left=Math.max(0,Math.round(box.x0*iw+space*(rowStart?2.45:.36))),right=Math.min(iw,Math.round(box.x1*iw-space*.5));
  if(right-left<space*2)continue;
  const columns=[],slices=[];let unknown=0,recognized=0,aligned=0;
  for(let s=0;s<6;s++){
   const line=Math.round(rowTop+s*space),y=Math.max(0,Math.floor(line-.63*space));
   const w=right-left,h=Math.min(ih-y,Math.ceil(1.26*space));if(h<=0)continue;
   canvas.width=w;canvas.height=h;c.drawImage(image,left,y,w,h,0,0,w,h);
   const data=c.getImageData(0,0,w,h),p=data.data,staffRows=[];
   for(let j=0;j<h;j++){
    let n=0;for(let x=0;x<w;x+=2)if(p[(j*w+x)*4]<195)n++;
    if(n>w*.22)staffRows.push(j);
   }
   if(!staffRows.length)continue;
   const center=staffRows[Math.floor(staffRows.length/2)];
   if(Math.abs(center-(line-y))>space*.22||staffRows.length>space*.22)continue;
   aligned++;
   const a=staffRows[0]-1,b=staffRows.at(-1)+1;
   const stringInk=box.printedPair ? Uint8Array.from({length:w},(_,x)=>staffRows.some(j=>p[(j*w+x)*4]<195)) : null;
   for(let x=0;x<w;x++)for(let j=0;j<h;j++){
    const i=(j*w+x)*4;
    if(Math.abs(j-center)>space*.49)p[i]=255;
    else if(j>a&&j<b && a>=0&&b<h)p[i]=Math.max(p[(a*w+x)*4],p[(b*w+x)*4]);
   }
   c.putImageData(data,0,0);
   const spans=[];let begin=-1;
   for(let x=0;x<=w;x++){
    let size=0;if(x<w)for(let j=0;j<h;j++)if(p[(j*w+x)*4]<145)size++;
    if(size>=2&&begin<0)begin=x;
    if(size<2&&begin>=0){if(x-begin>=2)spans.push([begin,x]);begin=-1;}
   }
   const chars=[];
   for(const [x,end] of spans){const shape=inkShape(c,x,0,end-x,h);
    if(!shape||shape.height<.24*space||shape.width>space*1.15)continue;
    if(shape.aspect<.18 && shape.height>space*.9)continue;
    if(shape.height>space*.9 && shape.aspect<.40 && (x<space*.8||w-end<space*.8))continue;
    const match=matchPrintedGlyph(shape,digits);
    // Keep a well-formed X even when its white border is just a pixel wide.
    if(stringInk && stringInk[x-2] && stringInk[end+1] && stringInk[x-4] && stringInk[end+3] && !(match.text==='X' && match.loss<.22))continue;
    if(match.loss>.40 || (shape.aspect<.16&&shape.height>.86*space)){unknown++;continue;}
    chars.push({ch:match.text,x:left+x,end:left+end,height:shape.height});
   }
   for(let i=0;i<chars.length;i++){
    const token=chars[i];if(!/^[0-9X]$/.test(token.ch)||token.height<space*.61)continue;
    if(token.ch==='X'){slices.push({x:(token.x+token.end)/2,n:{str:s+1,fret:0,isDead:true}});recognized++;continue;}
    let end=token.end,fret=+token.ch;
    const next=chars[i+1];let digitCount=1;
    if(next&&/^[12]$/.test(token.ch)&&/^\d$/.test(next.ch)&&next.x-end<.29*space&&next.height>=space*.61&&+(token.ch+next.ch)<=24){fret=+(token.ch+next.ch);end=next.end;i++;digitCount++;}
    const n={str:s+1,fret,isDead:false};
    const centerX=(token.x+end)/2;
    const before=chars[i-digitCount],after=chars[i+1];
    if(before?.ch==='('&&after?.ch===')'&&token.x-before.end<space*.38&&after.x-end<space*.38)n.isTiedDest=true;
    const small=[];let j=i+1;
    while(j<chars.length&&chars[j].x-end<space*.55&&chars[j].height<space*.61){small.push(chars[j].ch);end=chars[j].end;j++;}
    const touch=small.join('').match(/^<(\d{1,2})>$/);
    if(touch&&+touch[1]>fret){n.harmonicType='Artificial';n.harmonicFret=+touch[1]-fret;n.tech='harmonic';}
    slices.push({x:centerX,n});recognized++;
   }
  }
  if(aligned!==6||unknown>Math.max(3,recognized*.40)){
   if(box.printedPair)m.recognitionReview='弦线或符号待核对';
   continue;
  }
  if(!slices.length){if(unknown)continue;
   // Only clear an inferred bar when the string bands contained no unidentified ink.
   m.events=[{beat:0,dur:m.effectiveBeats||scan.beatsPerBar,isRestEvent:true,notes:[],normX:(box.x0+box.x1)/2}];continue;}
  for(const s of slices.sort((a,b)=>a.x-b.x)){
   let col=columns.at(-1);if(!col||s.x-col.x>space*.45){col={x:s.x,notes:[]};columns.push(col);}col.notes.push(s.n);
  }
  const widths=columns.slice(1).map((v,i)=>v.x-columns[i].x),sorted=[...widths].sort((a,b)=>a-b),typical=sorted[Math.floor(sorted.length/2)]||space*3;
  const units=[...widths,typical].map(d=>Math.max(.5,Math.round(d/typical*2)/2)),total=units.reduce((a,b)=>a+b,0);
  const target=m.effectiveBeats||scan.beatsPerBar,old=m.events;let beat=0;
  const optical=box.printedPair?readPrintedStaffRhythm(image,box,columns,target,canvas,c):null;
  if(box.printedPair&&columns.length>1&&!optical?.exact)m.recognitionReview='拍点待核对';
  else if(box.printedPair&&unknown)m.recognitionReview='符号待核对';
  m.events=columns.map((col,i)=>{
   const x=col.x/iw,prior=old.find(e=>Math.abs(e.normX-x)<space*.55/iw);
   const dur=optical?.durs[i]??target*units[i]/total,ev={beat,dur,normX:x,notes:col.notes,tech:col.notes.find(n=>n.tech)?.tech||'',staff5Pitches:prior?.staff5Pitches||[]};beat+=dur;return ev;
  });
  m.leadingRestBeats=0;
 }
 const first=scan.measures[0]?.origBox;
 if(first?.printedPair){const key=readPrintedTuning(image,first,canvas,c);if(key)scan.header.tuningKey=key;}
 if(first?.s5Y0){
  const gap=(first.s5Y1-first.s5Y0)*ih/4,w=Math.round(iw*.52),y0=Math.max(0,Math.floor(first.s5Y0*ih-7*gap)),h=Math.floor(first.s5Y0*ih-y0-gap*.15);
  if(h>0&&h<ih){canvas.width=w;canvas.height=h;c.drawImage(image,0,y0,w,h,0,0,w,h);
   const data=c.getImageData(0,0,w,h).data;let start=-1;
   for(let j=0;j<=h;j++){
    let count=0;if(j<h)for(let i=0;i<w;i+=2)if(data[(j*w+i)*4]<150)count++;
    if(count>=2&&start<0)start=j;
    if(count<2&&start>=0){const height=j-start;
     if(height>gap*.65&&height<gap*3.5){
      const groups=[];let last=-1000;
      for(let x=0;x<w;x++){let ink=false;for(let yy=start;yy<j;yy++)if(data[(yy*w+x)*4]<150){ink=true;break;}
       if(ink){if(x-last>height*.85)groups.push([x,x]);else groups.at(-1)[1]=x;last=x;}}
      for(const [groupX,end] of groups){let x=groupX,lastInk=groupX;
       for(let xx=groupX;xx<groupX+(end-groupX)*.25;xx++){let ink=false;for(let yy=start;yy<j;yy++)if(data[(yy*w+xx)*4]<150){ink=true;break;}
        if(ink){if(xx-lastInk>gap*.40)x=xx;lastInk=xx;}}
       const shape=inkShape(c,x,start,end-x+1,height);if(!shape||shape.aspect<3||shape.aspect>10)continue;
       const texts=Array.from({length:10},(_,i)=>`Capo. fret ${i}`),match=matchPrintedGlyph(shape,texts);
       if(match.loss<.30){let digitX=end;while(digitX>x){let count=0;for(let yy=start;yy<j;yy++)if(data[(yy*w+digitX)*4]<150)count++;if(!count)break;digitX--;}
        if(end>digitX+2){const digit=inkShape(c,digitX+1,start,end-digitX,height);if(digit){const read=matchPrintedGlyph(digit,digits.slice(0,10));if(read.loss<.33)scan.header.capo=Number(read.text);}}}
      }
     }start=-1;
    }
   }
  }
 }
 scan.crossCheck=verifyAndInferTuningCrossStaff(scan.measures,scan.header.tuningKey,scan.header.capo);
}
