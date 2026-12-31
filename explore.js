
(() => {
'use strict';
const $ = id => document.getElementById(id);
const map=$('map'), canvas=$('canvas'), ctx=canvas.getContext('2d');
const panel=$('details'), dialog=$('listDialog');
const embedded=document.body.classList.contains('embedded');
const mobile=()=>window.matchMedia('(max-width:760px)').matches;
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sports={Run:'Run',Ride:'Ride',Hike:'Hike',BackcountrySki:'Backcountry ski',OpenWaterSwim:'Open-water swim',AlpineSki:'Alpine ski'};
const sport=a=>sports[a.sport]||a.sport;
const fmtDate=d=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const fmtTime=s=>{s=Math.max(0,Math.round(s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),sec=s%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(sec).padStart(2,'0');};
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;}

let activities=[],byId=new Map(),selected=null,candidates=[],lastClick=null;
let W=1,H=1,dpr=1,caption=27,raf=0,hover=-1;
const view={zoom:1,x:0,y:0};
const MIN=1,MAX=16;
let returnFocus=null,openingScroll=null;

function decorate(){
 const icons=[
 '<path d="M4 12C2 3 20 2 20 10c0 5-8 4-9 8-2 4-5 1-2-1" fill="none" stroke="#000" stroke-dasharray="3 2"/>',
 '<path d="M4 4h16v16H4z" fill="none" stroke="#000" stroke-dasharray="3 2"/>',
 '<path d="M3 15l9-10 9 8-9 9z" fill="#fff" stroke="#000"/><path d="M3 15l5-5 8 8-4 4z" fill="#f8c" stroke="#000"/>',
 '<path d="M5 8l8-4 8 9-9 9z" fill="#ddd" stroke="#000"/><path d="M20 16l-2 4h4z" fill="#00f"/>',
 '<path d="M15 3l6 6-4 3-10 10-4-1 1-4L13 7z" fill="#fff" stroke="#000"/><path d="M15 3l6 6-3 2-6-6z" fill="#000"/>',
 '<circle cx="10" cy="10" r="6" fill="#e8ffff" stroke="#000" stroke-width="2"/><path d="M15 15l6 6" stroke="#000" stroke-width="3"/>',
 '<path d="M4 16L16 4l4 4L8 20l-5 1z" fill="#ff0" stroke="#000"/>',
 '<path d="M10 13L20 3l2 2-10 11z" fill="#840" stroke="#000"/><path d="M9 12l5 5-5 4H2z" fill="#008" stroke="#000"/>',
 '<path d="M5 9h9v13H5z" fill="#ddd" stroke="#000"/><path d="M7 5h5v4H7z" fill="#000"/><path d="M16 3h1m4 1h1m-4 3h1m4 2h1m-5 2h1m5 2h1" stroke="#008" stroke-width="2"/>',
 '<text x="3" y="20" font-size="22" font-family="Arial" font-weight="bold">A</text>',
 '<path d="M3 21L21 3" stroke="#000" stroke-width="2"/>',
 '<path d="M3 19C8 0 14 25 21 4" fill="none" stroke="#000" stroke-width="2"/>',
 '<rect x="3" y="5" width="18" height="14" fill="none" stroke="#000" stroke-width="2"/>',
 '<path d="M3 16L7 4l7 5 7-5-2 16z" fill="none" stroke="#000" stroke-width="2"/>',
 '<ellipse cx="12" cy="12" rx="10" ry="7" fill="none" stroke="#000" stroke-width="2"/>',
 '<rect x="3" y="5" width="18" height="14" rx="5" fill="none" stroke="#000" stroke-width="2"/>'
 ];
 icons.forEach((ic,i)=>{const el=document.createElement('div');el.className='tool'+(i===5?' chosen':'');el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ic+'</svg>';$('toolbox').append(el);});
 const opts=document.createElement('div');opts.className='tool-options';
 [2,4,7,10].forEach((h,i)=>{const el=document.createElement('i');el.style.height=h+'px';el.style.background=['#0050b8','#a020b0','#e02060','#ff8040'][i];opts.append(el);});
 $('toolbox').append(opts);
 const gold=document.createElement('div');gold.className='tool-gold';gold.textContent='2026';$('toolbox').append(gold);
 const colors=['#000000','#ffffff','#808080','#c0c0c0','#800000','#ff0000','#808000','#ffff00','#008000','#00ff00','#008080','#00ffff','#000080','#0000ff','#800080','#ff00ff','#808040','#ffff80','#004040','#00ff80','#0080ff','#80ffff','#004080','#8080ff','#8000ff','#ff0080','#804000','#ff8040'];
 colors.forEach(c=>{const el=document.createElement('i');el.style.background=c;$('palette').append(el);});
}

function geometry(){
 const plotH=Math.max(1,H-caption);
 const base=Math.max(1,Math.min(W,plotH)-24)/2;
 return {cx:W/2,cy:plotH/2,base};
}
function project(x,y){
 const g=geometry(),s=g.base*view.zoom;
 return [g.cx+(x/1000-view.x)*s,g.cy+(y/1000-view.y)*s];
}
function unproject(x,y){
 const g=geometry(),s=g.base*view.zoom;
 return [((x-g.cx)/s+view.x)*1000,((y-g.cy)/s+view.y)*1000];
}
function clampView(){
 view.zoom=Math.max(MIN,Math.min(MAX,view.zoom));
 if(view.zoom===MIN){view.x=0;view.y=0;return;}
 const lim=1.08-1/view.zoom;
 view.x=Math.max(-lim,Math.min(lim,view.x));
 view.y=Math.max(-lim,Math.min(lim,view.y));
}
function zoomAt(z,x=W/2,y=(H-caption)/2){
 const before=unproject(x,y);
 view.zoom=Math.max(MIN,Math.min(MAX,z));
 const g=geometry(),s=g.base*view.zoom;
 view.x=before[0]/1000-(x-g.cx)/s;
 view.y=before[1]/1000-(y-g.cy)/s;
 clampView();schedule();
}
function reset(){view.zoom=1;view.x=0;view.y=0;lastClick=null;schedule();}
function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw();});}

const density=document.createElement('canvas');
const dctx=density.getContext('2d');
let densityImage=null;
const palette=[
 [0,255,254,242],
 [1,130,170,226],
 [2,65,125,210],
 [4,20,75,184],
 [6,130,45,180],
 [9,220,40,105],
 [12,240,85,0],
 [16,224,145,0]
];

function setTransform(c,scale=1){
 const g=geometry(),s=g.base*view.zoom/1000;
 c.setTransform(scale*s,0,0,scale*s,scale*(g.cx-view.x*s*1000),scale*(g.cy-view.y*s*1000));
}
function draw(){
 const g=geometry();
 ctx.setTransform(1,0,0,1,0,0);
 ctx.fillStyle='#fffef2';ctx.fillRect(0,0,canvas.width,canvas.height);
 const plotH=Math.max(1,H-caption);
 ctx.save();
 ctx.beginPath();ctx.rect(0,0,canvas.width,plotH*dpr);ctx.clip();

 const ds=Math.min(dpr,1.5);
 const dw=Math.max(1,Math.round(W*ds)),dh=Math.max(1,Math.round(plotH*ds));
 if(density.width!==dw||density.height!==dh){density.width=dw;density.height=dh;}
 drawDensity(dw,dh,ds);
 ctx.drawImage(density,0,0,canvas.width,plotH*dpr);

 setTransform(ctx,dpr);
 const unit=1000/(g.base*view.zoom);
 ctx.lineJoin='round';ctx.lineCap='round';
 if(hover>=0 && hover!==selected && byId.has(hover)){
   ctx.strokeStyle='rgba(0,0,100,.9)';ctx.lineWidth=2.4*unit;ctx.stroke(byId.get(hover).path);
 }
 if(selected!==null && byId.has(selected)){
   const a=byId.get(selected),p=a.p;
   ctx.strokeStyle='#ffffff';ctx.globalAlpha=1;ctx.lineWidth=8*unit;ctx.stroke(a.path);
   ctx.strokeStyle='#800000';ctx.lineWidth=5.4*unit;ctx.stroke(a.path);
   ctx.strokeStyle='#ff1010';ctx.lineWidth=3.2*unit;ctx.stroke(a.path);
   ctx.setTransform(dpr,0,0,dpr,0,0);
   for(const [idx,fill] of [[0,'#00c000'],[p.length-2,'#ffff00']]){
     const [x,y]=project(p[idx],p[idx+1]);
     ctx.fillStyle='#000';ctx.fillRect(x-5,y-5,10,10);
     ctx.fillStyle=fill;ctx.fillRect(x-3.5,y-3.5,7,7);
   }
 }
 ctx.restore();
 ctx.setTransform(1,0,0,1,0,0);
 $('zoomLevel').textContent=Math.round(view.zoom*100)+'%';
 $('zoomOut').disabled=view.zoom<=MIN+.001;
 $('zoomIn').disabled=view.zoom>=MAX-.001;
}

let countGrid=new Uint16Array(0);
function drawDensity(dw,dh,ds){
 if(countGrid.length!==dw*dh)countGrid=new Uint16Array(dw*dh);
 else countGrid.fill(0);
 const g=geometry(),scale=g.base*view.zoom/1000*ds;
 const ox=(g.cx-view.x*g.base*view.zoom)*ds;
 const oy=(g.cy-view.y*g.base*view.zoom)*ds;
 for(const a of activities){
   const p=a.p;
   let x0=p[0]*scale+ox,y0=p[1]*scale+oy;
   let last=-1;
   for(let k=2;k<p.length;k+=2){
     const x1=p[k]*scale+ox,y1=p[k+1]*scale+oy;
     if(!((x0< -2&&x1< -2)||(x0>dw+2&&x1>dw+2)||(y0< -2&&y1< -2)||(y0>dh+2&&y1>dh+2))){
       const dx=x1-x0,dy=y1-y0;
       const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
       for(let j=0;j<=steps;j++){
         const x=Math.round(x0+dx*j/steps),y=Math.round(y0+dy*j/steps);
         if(x>=0&&y>=0&&x<dw&&y<dh){
           const id=y*dw+x;
           if(id!==last){if(countGrid[id]<65535)countGrid[id]++;last=id;}
         }
       }
     }
     x0=x1;y0=y1;
   }
 }
 if(!densityImage||densityImage.width!==dw||densityImage.height!==dh)densityImage=dctx.createImageData(dw,dh);
 const data=densityImage.data;
 const dim=selected!==null;
 for(let i=0,j=0;i<countGrid.length;i++,j+=4){
   const n=countGrid[i];
   let c=palette[0];
   if(n){
     for(let k=1;k<palette.length;k++){if(n>=palette[k][0])c=palette[k];else break;}
   }
   if(dim&&n){
     data[j]=255-(255-c[1])*.22;
     data[j+1]=254-(254-c[2])*.22;
     data[j+2]=242-(242-c[3])*.22;
   }else{data[j]=c[1];data[j+1]=c[2];data[j+2]=c[3];}
   data[j+3]=255;
 }
 dctx.putImageData(densityImage,0,0);
}

function segmentDistance(px,py,ax,ay,bx,by){
 const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
 const t=l?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)):0;
 return Math.hypot(px-(ax+t*dx),py-(ay+t*dy));
}
function hitTest(x,y,tolerance=12){
 if(x<0||y<0||x>W||y>=H-caption)return [];
 const [wx,wy]=unproject(x,y);
 const g=geometry(),scale=g.base*view.zoom/1000;
 const worldTol=tolerance/scale;
 const hits=[];
 for(const a of activities){
   if(wx<a.minX-worldTol||wx>a.maxX+worldTol||wy<a.minY-worldTol||wy>a.maxY+worldTol)continue;
   const p=a.p;let best=Infinity;
   for(let k=0;k<p.length-2;k+=2){
     const d=segmentDistance(wx,wy,p[k],p[k+1],p[k+2],p[k+3]);
     if(d<best)best=d;
   }
   best*=scale;
   if(best<=tolerance)hits.push({i:a.i,distance:best});
 }
 hits.sort((a,b)=>a.distance-b.distance||a.i-b.i);
 return hits;
}

function renderProfile(a){
 const box=$('profileBox'),el=$('profile');
 el.replaceChildren();
 const p=a.profile;
 if(!Array.isArray(p)||p.length<2){box.hidden=true;return;}
 box.hidden=false;
 let min=Math.min(...p),max=Math.max(...p);
 const low=min,high=max;
 if(max-min<10){const mid=(max+min)/2;min=mid-5;max=mid+5;}
 const sw=Math.max(240,el.clientWidth||340);
 const sh=Math.max(50,el.clientHeight||112);
 el.setAttribute('viewBox','0 0 '+sw+' '+sh);
 const left=43,right=sw-8,top=8,bottom=sh-8;
 const X=k=>left+k/(p.length-1)*(right-left);
 const Y=v=>bottom-(v-min)/(max-min)*(bottom-top);
 for(let k=0;k<=2;k++){
   const y=top+(bottom-top)*k/2;
   el.append(svg('line',{x1:left,x2:right,y1:y,y2:y,stroke:'#d0d0c8','stroke-dasharray':'3 3'}));
   const v=max-(max-min)*k/2;
   el.append(svg('text',{x:left-6,y:y+4,'text-anchor':'end','font-size':11,fill:'#333','font-family':'Arial, sans-serif'},String(Math.round(v))));
 }
 const pts=p.map((v,k)=>X(k).toFixed(1)+','+Y(v).toFixed(1)).join(' ');
 el.append(svg('polygon',{points:left+','+bottom+' '+pts+' '+right+','+bottom,fill:'#80ffff'}));
 el.append(svg('polyline',{points:pts,fill:'none',stroke:'#000080','stroke-width':2,'stroke-linejoin':'round'}));
 el.append(svg('path',{d:'M'+left+' '+top+'V'+bottom+'H'+right,fill:'none',stroke:'#808080'}));
 $('profileRange').textContent=low.toLocaleString('en-US')+'–'+high.toLocaleString('en-US')+' m';
 el.setAttribute('aria-label','Elevation profile, minimum '+low+' metres, maximum '+high+' metres');
}

let cycleMode='all';
function select(i,opts={}){
 const a=byId.get(Number(i));if(!a)return false;
 const opening=selected===null;
 selected=a.i;
 if(opts.candidates)candidates=opts.candidates.slice();
 else if(!opts.keepCandidates)candidates=activities.map(x=>x.i);
 if(!candidates.includes(a.i))candidates=[a.i];
 $('activityName').textContent=a.name;
 $('date').textContent=fmtDate(a.date);$('date').dateTime=a.date;
 $('sport').textContent=sport(a);$('sportValue').textContent=sport(a);
 $('distance').textContent=Number(a.km).toLocaleString('en-US',{maximumFractionDigits:1})+' km';
 $('duration').textContent=fmtTime(a.sec);
 $('elevation').textContent=a.elev==null?'—':Number(a.elev).toLocaleString('en-US')+' m';
 renderProfile(a);
 const link=$('strava');
 if(typeof a.stravaId==='string'&&/^\d+$/.test(a.stravaId)){
   link.href='https://www.strava.com/activities/'+a.stravaId;link.hidden=false;$('noLink').hidden=true;
 }else{
   link.removeAttribute('href');link.hidden=true;$('noLink').hidden=false;
 }
 const pos=candidates.indexOf(a.i);
 $('cycleLabel').textContent=cycleMode==='nearby'?'Paths near your click':'All activities';
 $('cycleCount').textContent=(pos+1)+' / '+candidates.length;
 $('prevTrack').disabled=candidates.length<2;$('nextTrack').disabled=candidates.length<2;
 hover=-1;$('tooltip').hidden=true;
 if(opening){openingScroll=window.scrollY;returnFocus=document.activeElement;panel.querySelector('.details-body').scrollTop=0;}
 panel.inert=false;panel.setAttribute('aria-hidden','false');
 document.body.classList.add('has-selection');
 if(embedded){fitEmbeddedMap();resize();renderProfile(a);}
 $('announcement').textContent='Selected '+a.name+', '+fmtDate(a.date)+', '+sport(a)+'.';
 schedule();
 if(mobile()&&opening&&!embedded){
   // Fit and scroll the whole map into the area above the bottom sheet.
   setTimeout(()=>{
     if(selected===null)return;
     const sheetTop=innerHeight-panel.offsetHeight;
     map.style.maxWidth=Math.max(160,Math.floor(sheetTop-20))+'px';
     map.style.marginLeft='auto';map.style.marginRight='auto';
     resize();
     const r=map.getBoundingClientRect();
     window.scrollTo({top:Math.max(0,scrollY+r.top-8),behavior:reduced()?'auto':'smooth'});
   },40);
 }
 return true;
}
function cycle(delta=1){
 if(selected===null)return;
 let pos=candidates.indexOf(selected);
 pos=(pos+delta+candidates.length)%candidates.length;
 select(candidates[pos],{keepCandidates:true});
}
function close(){
 if(selected===null)return;
 const focusInside=panel.contains(document.activeElement);
 selected=null;lastClick=null;
 document.body.classList.remove('has-selection');
 map.style.maxWidth='';map.style.marginLeft='';map.style.marginRight='';
 if(mobile()&&openingScroll!==null&&!embedded){
   window.scrollTo({top:openingScroll,behavior:'auto'});
 }
 openingScroll=null;
 panel.inert=true;panel.setAttribute('aria-hidden','true');
 $('announcement').textContent='Activity details closed.';
 if(focusInside){
   const target=returnFocus&&returnFocus.isConnected&&returnFocus!==document.body&&!panel.contains(returnFocus)?returnFocus:map;
   target.focus({preventScroll:true});
 }
 schedule();
}
function pick(x,y,type='mouse'){
 const tol=type==='touch'||type==='pen'?24:12;
 const hits=hitTest(x,y,tol);
 if(!hits.length){lastClick=null;return null;}
 const ids=hits.map(h=>h.i);
 let chosen=ids[0];
 if(lastClick&&selected!==null&&Math.hypot(x-lastClick.x,y-lastClick.y)<(type==='touch'?18:8)){
   const same=lastClick.ids;
   const pos=same.indexOf(selected);
   if(pos>=0&&same.length>1){
     chosen=same[(pos+1)%same.length];
     cycleMode='nearby';
     select(chosen,{candidates:same,point:[x,y]});
     return chosen;
   }
 }
 cycleMode='nearby';
 lastClick={x,y,ids};
 select(chosen,{candidates:ids,point:[x,y]});
 return chosen;
}

const pointers=new Map();
let gesture=null;
function local(e){const r=map.getBoundingClientRect();return [e.clientX-r.left-map.clientLeft,e.clientY-r.top-map.clientTop];}
function pinchInfo(){
 const [a,b]=[...pointers.values()];
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
}
map.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'&&e.button!==0)return;
 e.preventDefault();
 if(e.isPrimary&&pointers.size){
   pointers.clear();gesture=null;map.classList.remove('dragging');
 }
 map.focus({preventScroll:true});
 map.setPointerCapture(e.pointerId);
 const [x,y]=local(e);pointers.set(e.pointerId,{x,y});
 $('tooltip').hidden=true;
 if(pointers.size===1){
   gesture={type:e.pointerType,startX:x,startY:y,moved:false,multi:false,view:{...view}};
 }else if(pointers.size>=2){
   const p=pinchInfo();
   gesture={...gesture,moved:true,multi:true,pinch:p,anchor:unproject(p.x,p.y),view:{...view}};
 }
});
map.addEventListener('pointermove',e=>{
 const [x,y]=local(e);
 if(!pointers.has(e.pointerId)){
   if(e.pointerType==='mouse'){
     const hits=hitTest(x,y,8);
     const next=hits.length?hits[0].i:-1;
     if(next!==hover){hover=next;schedule();}
     const tip=$('tooltip');
     if(next>=0){
       const a=byId.get(next);tip.textContent=a.name+' · '+fmtDate(a.date);tip.hidden=false;
       tip.style.left=Math.max(4,Math.min(W-tip.offsetWidth-4,x+14))+'px';
       tip.style.top=Math.max(4,Math.min(H-caption-tip.offsetHeight-4,y+14))+'px';
     }else tip.hidden=true;
     const [wx,wy]=unproject(x,y);
     $('coords').textContent=Math.round(wx)+', '+Math.round(wy);
   }
   return;
 }
 pointers.set(e.pointerId,{x,y});
 if(!gesture)return;
 if(pointers.size>=2&&gesture.pinch){
   const p=pinchInfo();
   view.zoom=Math.max(MIN,Math.min(MAX,gesture.view.zoom*p.d/gesture.pinch.d));
   const g=geometry(),s=g.base*view.zoom;
   view.x=gesture.anchor[0]/1000-(p.x-g.cx)/s;
   view.y=gesture.anchor[1]/1000-(p.y-g.cy)/s;
   clampView();lastClick=null;schedule();return;
 }
 if(gesture.multi){
   if(pointers.size===1){
    const dx=x-gesture.startX,dy=y-gesture.startY;
    const g=geometry(),s=g.base*gesture.view.zoom;
    view.x=gesture.view.x-dx/s;view.y=gesture.view.y-dy/s;
    clampView();schedule();
   }
   return;
 }
 const dx=x-gesture.startX,dy=y-gesture.startY;
 if(!gesture.moved&&Math.hypot(dx,dy)>(gesture.type==='mouse'?5:10))gesture.moved=true;
 if(gesture.moved){
   map.classList.add('dragging');
   const g=geometry(),s=g.base*gesture.view.zoom;
   view.x=gesture.view.x-dx/s;view.y=gesture.view.y-dy/s;
   clampView();lastClick=null;schedule();
 }
});
function endPointer(e,cancel=false){
 if(!pointers.has(e.pointerId))return;
 pointers.delete(e.pointerId);
 if(map.hasPointerCapture(e.pointerId))map.releasePointerCapture(e.pointerId);
 if(gesture&&!gesture.moved&&!gesture.multi&&!cancel){
   const [x,y]=local(e);pick(x,y,gesture.type);
 }
 if(pointers.size===0){gesture=null;map.classList.remove('dragging');}
 else if(pointers.size===1){
   const [p]=[...pointers.values()];
   gesture={...gesture,startX:p.x,startY:p.y,view:{...view},multi:true,pinch:null,moved:true};
 }
}
map.addEventListener('pointerup',e=>endPointer(e));
map.addEventListener('pointercancel',e=>endPointer(e,true));
map.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))endPointer(e,true);});
map.addEventListener('pointerleave',()=>{if(hover!==-1){hover=-1;schedule();}$('tooltip').hidden=true;});
map.addEventListener('wheel',e=>{
 e.preventDefault();
 const [x,y]=local(e);
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1);
 $('tooltip').hidden=true;lastClick=null;
 zoomAt(view.zoom*Math.exp(-Math.max(-200,Math.min(200,delta))*.0022),x,y);
},{passive:false});
// Keep touch gestures on the map from zooming or scrolling the browser.
for(const name of ['touchstart','touchmove']){
 map.addEventListener(name,e=>{if(e.cancelable)e.preventDefault();},{passive:false});
}
for(const name of ['touchend','touchcancel']){
 map.addEventListener(name,e=>{
   if(name==='touchend'&&e.cancelable)e.preventDefault();
   if(e.touches.length===0&&[...pointers.keys()].length){
     // Pointer events normally finish first. Release any remaining captured touch.
     queueMicrotask(()=>{
       if(e.touches.length===0){
         for(const id of [...pointers.keys()]){
           try{if(map.hasPointerCapture(id))map.releasePointerCapture(id);}catch(_){}
         }
         pointers.clear();gesture=null;map.classList.remove('dragging');
       }
     });
   }
 },{passive:false});
}
window.addEventListener('blur',()=>{
 pointers.clear();gesture=null;map.classList.remove('dragging');
});
map.addEventListener('contextmenu',e=>e.preventDefault());
for(const name of ['gesturestart','gesturechange','gestureend'])map.addEventListener(name,e=>e.preventDefault(),{passive:false});

// Browsers can suppress the click immediately following a pinch or touch pan.
// Activate map controls on a completed touch, and ignore the corresponding click.
function mapControl(id,action){
 const el=$(id);
 let touch=null,lastTouchActivation=-Infinity;
 el.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='touch')return;
   if(!e.isPrimary){touch=null;return;}
   touch={id:e.pointerId,x:e.clientX,y:e.clientY,cancelled:false};
 });
 el.addEventListener('pointermove',e=>{
   if(touch&&touch.id===e.pointerId&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>12)touch.cancelled=true;
 });
 el.addEventListener('pointerup',e=>{
   if(e.pointerType!=='touch'||!touch||touch.id!==e.pointerId)return;
   const t=touch;touch=null;
   const r=el.getBoundingClientRect();
   if(t.cancelled||el.disabled||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
   lastTouchActivation=performance.now();
   action();
 });
 el.addEventListener('pointercancel',()=>{touch=null;});
 el.addEventListener('click',e=>{
   if(e.detail!==0&&performance.now()-lastTouchActivation<1000){
     lastTouchActivation=-Infinity;
     e.preventDefault();return;
   }
   action();
 });
}
mapControl('zoomIn',()=>{clearLastClick();zoomAt(view.zoom*1.5);});
mapControl('zoomOut',()=>{clearLastClick();zoomAt(view.zoom/1.5);});
mapControl('reset',reset);
mapControl('menuReset',reset);
function clearLastClick(){lastClick=null;}
$('closeDetails').addEventListener('click',close);
$('prevTrack').addEventListener('click',()=>cycle(-1));
$('nextTrack').addEventListener('click',()=>cycle(1));
$('taskMap').addEventListener('click',()=>map.focus({preventScroll:false}));

map.addEventListener('keydown',e=>{
 const step=.15/view.zoom;
 if(e.key==='+'||e.key==='='){zoomAt(view.zoom*1.5);}
 else if(e.key==='-'||e.key==='_'){zoomAt(view.zoom/1.5);}
 else if(e.key==='0'){reset();}
 else if(e.key==='ArrowLeft'){view.x-=step;clampView();schedule();}
 else if(e.key==='ArrowRight'){view.x+=step;clampView();schedule();}
 else if(e.key==='ArrowUp'){view.y-=step;clampView();schedule();}
 else if(e.key==='ArrowDown'){view.y+=step;clampView();schedule();}
 else if(e.key==='Enter'){pick(W/2,(H-caption)/2,'mouse');}
 else return;
 e.preventDefault();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
   if(dialog.open){e.preventDefault();dialog.close();}
   else if(selected!==null){e.preventDefault();close();}
 }
});

function renderList(){
 const q=$('search').value.trim().toLocaleLowerCase();
 const filter=$('sportFilter').value;
 const list=$('activityList');list.replaceChildren();
 const matches=activities.filter(a=>(!filter||a.sport===filter)&&(!q||(a.name+' '+a.date+' '+fmtDate(a.date)+' '+sport(a)).toLocaleLowerCase().includes(q)));
 const frag=document.createDocumentFragment();
 for(const a of matches){
   const li=document.createElement('li'),b=document.createElement('button');
   b.type='button';b.dataset.index=String(a.i);
   if(a.i===selected)b.setAttribute('aria-current','true');
   const n=document.createElement('span');n.className='li-name';n.textContent=a.name;
   const d=document.createElement('span');d.className='li-dist';d.textContent=Number(a.km).toLocaleString('en-US',{maximumFractionDigits:1})+' km';
   const m=document.createElement('span');m.className='li-meta';m.textContent=fmtDate(a.date)+' · '+sport(a);
   b.append(n,d,m);li.append(b);frag.append(li);
 }
 if(!matches.length){const li=document.createElement('li');li.className='empty';li.textContent='No matching activities.';frag.append(li);}
 list.append(frag);
 $('listCount').textContent=matches.length+' of '+activities.length+' activities';
}
function openList(){
 $('search').value='';$('sportFilter').value='';renderList();
 dialog.showModal();
 const current=$('activityList').querySelector('[aria-current=true]');
 if(current)current.scrollIntoView({block:'center'});
 if(!mobile())$('search').focus({preventScroll:true});
 else $('closeList').focus({preventScroll:true});
}
for(const id of ['openList','menuList','panelList','taskList'])$(id).addEventListener('click',openList);
$('closeList').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
$('search').addEventListener('input',renderList);
$('sportFilter').addEventListener('change',renderList);
$('activityList').addEventListener('click',e=>{
 const b=e.target.closest('button[data-index]');if(!b)return;
 dialog.close();lastClick=null;cycleMode='all';
 select(Number(b.dataset.index));
 map.focus({preventScroll:true});
});

function fitEmbeddedMap(){
 if(!embedded)return;
 const area=map.parentElement;
 const cs=getComputedStyle(area);
 const aw=area.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
 const ah=area.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
 const side=Math.max(80,Math.floor(Math.min(aw,ah)));
 map.style.width=side+'px';map.style.height=side+'px';
}
function resize(){
 fitEmbeddedMap();
 const r=map.getBoundingClientRect();
 W=map.clientWidth||r.width;H=map.clientHeight||r.height;
 caption=map.querySelector('.map-caption').offsetHeight;
 dpr=document.body.classList.contains('embedded-story')?2.5:Math.min(window.devicePixelRatio||1,2);
 canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
 schedule();
}
new ResizeObserver(resize).observe(map);
if(embedded)new ResizeObserver(resize).observe(map.parentElement);
window.addEventListener('resize',()=>{if(selected!==null && byId.has(selected))renderProfile(byId.get(selected));});

decorate();
if(mobile()||window.matchMedia('(pointer:coarse)').matches)$('mapHelp').textContent='Tap a path for details. Pinch to zoom; drag to pan.';
const ready=fetch('activities.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(data=>{
 activities=data.activities.map(a=>{
   const p=a.p,path=new Path2D();let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
   for(let k=0;k<p.length;k+=2){
     if(k===0)path.moveTo(p[k],p[k+1]);else path.lineTo(p[k],p[k+1]);
     minX=Math.min(minX,p[k]);maxX=Math.max(maxX,p[k]);minY=Math.min(minY,p[k+1]);maxY=Math.max(maxY,p[k+1]);
   }
   return {...a,path,minX,minY,maxX,maxY};
 });
 byId=new Map(activities.map(a=>[a.i,a]));
 $('trackCount').textContent=activities.length+' tracks';
 for(const s of [...new Set(activities.map(a=>a.sport))].sort()){
   const o=document.createElement('option');o.value=s;o.textContent=sports[s]||s;$('sportFilter').append(o);
 }
 $('loading').hidden=true;resize();draw();
 const params=new URLSearchParams(location.search);
 if(params.has('activity')&&/^\d+$/.test(params.get('activity'))){cycleMode='all';select(Number(params.get('activity')));}
 document.body.dataset.ready='1';
}).catch(err=>{
 $('loading').textContent='Could not load the GPS tracks. Please reload the page.';
 console.error(err);
});

function storyRender(t){
 const clamp=v=>Math.max(0,Math.min(1,v));
 const ease=v=>{v=clamp(v);return v*v*(3-2*v);};
 let target=null,z=1;
 const first=activities.find(a=>a.date==='2026-03-22'&&a.sport==='Run')||activities[0];
 const second=activities.find(a=>a.date==='2026-05-24'&&a.sport==='Ride')||activities[activities.length-1];
 if(t<2500){target=null;z=1;}
 else if(t<9000){
   target=first;
   z=t<6000?1+.8*ease((t-3500)/2200):1.8-.8*ease((t-7000)/1800);
 }else if(t<14000){
   target=second;
   z=1+.65*ease((t-9800)/2200);
 }else{target=null;z=1;}
 if(target){
   if(selected!==target.i){cycleMode='all';select(target.i);}
 }else if(selected!==null)close();
 view.zoom=z;view.x=0;view.y=0;
 fitEmbeddedMap();
 // Draw immediately so every captured video frame is deterministic.
 draw();
}
window.explore={
 storyRender,
 ready,
 select:(i)=>{lastClick=null;cycleMode='all';return select(i);},
 close,reset,hitTest,pick,cycle,
 zoom:z=>zoomAt(Number(z)),
 getState:()=>({ready:document.body.dataset.ready==='1',count:activities.length,selected,zoom:view.zoom,x:view.x,y:view.y,candidates:candidates.slice()}),
 getPoint:(i,point=48)=>{
   const a=byId.get(Number(i));if(!a)return null;
   const k=Math.max(0,Math.min(a.p.length/2-1,point))*2;
   const [x,y]=project(a.p[k],a.p[k+1]),r=map.getBoundingClientRect();
   return {x:r.left+map.clientLeft+x,y:r.top+map.clientTop+y};
 }
};
})();
