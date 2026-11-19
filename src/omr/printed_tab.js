// Refine clean, printed staff/TAB pairs at source resolution. Coordinate boxes still refer to the whole page.
const tabGlyphTemplates = new Map();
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
 return {text:winner,loss};
}
function refinePrintedTab(scan,image){
 const iw=image.naturalWidth||image.width, ih=image.naturalHeight||image.height;
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
 const digits='0123456789()<>'.split('');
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
    if(shape.height>space*.9 && shape.aspect<.40 && (x<space*.8||w-end<space*.8))continue;
    const match=matchPrintedGlyph(shape,digits);
    if(match.loss>.40 || (shape.aspect<.16&&shape.height>.86*space)){unknown++;continue;}
    chars.push({ch:match.text,x:left+x,end:left+end,height:shape.height});
   }
   for(let i=0;i<chars.length;i++){
    const token=chars[i];if(!/^\d$/.test(token.ch)||token.height<space*.61)continue;
    let end=token.end,fret=+token.ch;
    const next=chars[i+1];if(next&&/^\d$/.test(next.ch)&&next.x-end<.19*space&&next.height>=space*.61&&+(token.ch+next.ch)<=24){fret=+(token.ch+next.ch);end=next.end;i++;}
    const n={str:s+1,fret,isDead:false};
    const small=[];let j=i+1;
    while(j<chars.length&&chars[j].x-end<space*.55&&chars[j].height<space*.61){small.push(chars[j].ch);end=chars[j].end;j++;}
    const touch=small.join('').match(/^<(\d{1,2})>$/);
    if(touch&&+touch[1]>fret){n.harmonicType='Artificial';n.harmonicFret=+touch[1]-fret;n.tech='harmonic';}
    slices.push({x:token.x+token.height*.25,n});recognized++;
   }
   // The paired parentheses belong to the held note on this string.
   for(let i=1;i+1<chars.length;i++)if(chars[i-1].ch==='('&&chars[i+1].ch===')'){
    const item=slices.find(v=>v.n.str===s+1&&Math.abs(v.x-chars[i].x)<space*.4);if(item)item.n.isTiedDest=true;
   }
  }
  if(aligned!==6||unknown>Math.max(3,recognized*.40))continue;
  if(!slices.length){if(unknown)continue;
   // Only clear an inferred bar when the string bands contained no unidentified ink.
   m.events=[{beat:0,dur:m.effectiveBeats||scan.beatsPerBar,isRestEvent:true,notes:[],normX:(box.x0+box.x1)/2}];continue;}
  for(const s of slices.sort((a,b)=>a.x-b.x)){
   let col=columns.at(-1);if(!col||s.x-col.x>space*.45){col={x:s.x,notes:[]};columns.push(col);}col.notes.push(s.n);
  }
  const widths=columns.slice(1).map((v,i)=>v.x-columns[i].x),sorted=[...widths].sort((a,b)=>a-b),typical=sorted[Math.floor(sorted.length/2)]||space*3;
  const units=[...widths,typical].map(d=>Math.max(.5,Math.round(d/typical*2)/2)),total=units.reduce((a,b)=>a+b,0);
  const target=m.effectiveBeats||scan.beatsPerBar,old=m.events;let beat=0;
  m.events=columns.map((col,i)=>{
   const x=col.x/iw,prior=old.find(e=>Math.abs(e.normX-x)<space*.55/iw);
   const dur=target*units[i]/total,ev={beat,dur,normX:x,notes:col.notes,tech:col.notes.find(n=>n.tech)?.tech||'',staff5Pitches:prior?.staff5Pitches||[]};beat+=dur;return ev;
  });
  m.leadingRestBeats=0;
 }
 const first=scan.measures[0]?.origBox;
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
