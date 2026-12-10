'use strict';
/* ===================== util ===================== */
const $=s=>document.querySelector(s);
function pcap(el,id){try{el.setPointerCapture(id)}catch(_){}}
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const raf=()=>new Promise(r=>requestAnimationFrame(r));
function newCanvas(w,h){const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);return c}
function freeCanvas(c){if(c){c.width=1;c.height=1}}
function toBlob(c,type='image/png',q){return new Promise(r=>c.toBlob(b=>r(b),type,q))}
function esc(s){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
let toastT;function toast(msg,ms=2200){const t=$('#toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.add('hidden'),ms)}
function hexToRgb(h){h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16);return[(n>>16)&255,(n>>8)&255,n&255]}
function rgbToHex(r,g,b){return'#'+[r,g,b].map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('')}
function hsvToRgb(h,s,v){const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1))};return[f(5)*255,f(3)*255,f(1)*255]}
function rgbToHsv(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;if(d){if(mx===r)h=((g-b)/d)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;if(h<0)h+=360}return[h,mx?d/mx:0,mx]}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
function blobToDataURL(b){return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})}
async function dataURLToBlob(u){return (await fetch(u)).blob()}

/* ===================== IndexedDB ===================== */
const DB={db:null,
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('kanvas-adik',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('docs',{keyPath:'id'});d.createObjectStore('kv');d.createObjectStore('blobs');d.createObjectStore('tl')};r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
  tx(store,mode,fn){return new Promise((res,rej)=>{const t=this.db.transaction(store,mode);const s=t.objectStore(store);const q=fn(s);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})},
  all(){return this.tx('docs','readonly',s=>s.getAll())},
  get(id){return this.tx('docs','readonly',s=>s.get(id))},
  put(rec){return this.tx('docs','readwrite',s=>s.put(rec))},
  del(id){return this.tx('docs','readwrite',s=>s.delete(id))},
  kget(k){return this.tx('kv','readonly',s=>s.get(k))},
  kput(k,v){return this.tx('kv','readwrite',s=>s.put(v,k))},
  bget(k){return this.tx('blobs','readonly',s=>s.get(k))},
  bput(k,v){return this.tx('blobs','readwrite',s=>s.put(v,k))},
  bdel(keys){return this.tx('blobs','readwrite',s=>{keys.forEach(k=>s.delete(k))})},
  tput(k,v){return this.tx('tl','readwrite',s=>s.put(v,k))},
  tdelDoc(id){return this.tx('tl','readwrite',s=>s.delete(IDBKeyRange.bound(id+':',id+':\uffff')))}
};
async function deleteDocAll(rec){await DB.del(rec.id);await DB.bdel([...rec.layers.map(l=>l.blobKey).filter(Boolean),...animKeysOfRec(rec)]);await DB.tdelDoc(rec.id)}
async function recWithBlobs(rec){const out={...rec,layers:[]};for(const l of rec.layers)out.layers.push({...l,blob:l.blobKey?await DB.bget(l.blobKey):null});return out}

/* ===================== settings ===================== */
const ST={ // persisted settings
  tool:'brush',brushId:'dip_hard',eraserBrushId:'dip_hard',
  per:{}, // brushId -> {size,opac}
  eraserSize:30,eraserOpac:1,
  color:[0,0,0],alpha:1,recent:[],palette:['#000000','#ffffff','#ff3b30','#ff9500','#ffcc00','#34c759','#00c7be','#0a84ff','#5e5ce6','#bf5af2','#ff2d55','#a2845e'],
  stab:3,taperForce:true,velSize:false,quick:true,
  fillTol:20,fillRef:'layer',fillGap:2,fillExpand:true,
  urPos:null,bOver:{},custom:[],favs:[],ruler:'off',sym:{mode:'none',n:6,cx:.5,cy:.5},smudgeSize:30,smudgeStr:.6,selMode:'rect',selOp:'replace',bcat:'all'
};
function perOf(id){if(!ST.per[id]){const b=getBrush(id);ST.per[id]={size:b.size,opac:b.opac||1}}return ST.per[id]}
function curSize(){return ST.tool==='eraser'?ST.eraserSize:ST.tool==='smudge'?ST.smudgeSize:perOf(ST.brushId).size}
function curOpac(){return ST.tool==='eraser'?ST.eraserOpac:ST.tool==='smudge'?ST.smudgeStr:perOf(ST.brushId).opac}
function setCurSize(v){if(ST.tool==='eraser')ST.eraserSize=v;else if(ST.tool==='smudge')ST.smudgeSize=Math.max(4,v);else perOf(ST.brushId).size=v}
function setCurOpac(v){if(ST.tool==='eraser')ST.eraserOpac=v;else if(ST.tool==='smudge')ST.smudgeStr=v;else perOf(ST.brushId).opac=v}
let saveSTT;function saveST(){clearTimeout(saveSTT);saveSTT=setTimeout(()=>DB.kput('settings',JSON.parse(JSON.stringify(ST))).catch(()=>{}),400)}

/* ===================== document state ===================== */
let D=null;            // {id,name,w,h,bg,created,timelapse:[]}
let L=[];              // layers bottom->top
let A=0;               // active index
let activeDirty=false;
let busyN=0;
const R={below:null,above:null,group:null,tmp:null,scratch:null,gs:0,ge:0,stroke:null};
const BLENDS=[['normal','Normal'],['multiply','Multiply'],['screen','Screen'],['overlay','Overlay'],['add','Add (Glow)'],['darken','Darken'],['lighten','Lighten'],['color-burn','Color Burn'],['color-dodge','Color Dodge']];
const gco=b=>b==='normal'?'source-over':b==='add'?'lighter':b;
function act(){return L[A]}
function mkLayer(name){return{type:'raster',folder:null,id:uid(),name:name||('Layer '+(L.length+1)),visible:true,opacity:1,blend:'normal',alphaLock:false,clip:false,isRef:false,blob:null,blobKey:null,thumb:null,canvas:null}}
function metaOf(l){return{id:l.id,name:l.name,visible:l.visible,opacity:l.opacity,blend:l.blend,alphaLock:l.alphaLock,clip:l.clip,isRef:l.isRef,type:l.type||'raster',adj:l.adj?JSON.parse(JSON.stringify(l.adj)):null,folder:l.folder||null}}
const isClip=i=>i>0&&L[i].clip&&L[i].type!=='adjust'&&L[i-1].type!=='adjust';
function groupBounds(i){let s=i;while(s>0&&L[s].clip)s--;let e=i;while(e+1<L.length&&L[e+1].clip)e++;return[s,e]}
function setBusy(on,msg){busyN+=on?1:-1;if(busyN<0)busyN=0;const b=$('#busy');if(msg)b.textContent=msg;b.classList.toggle('hidden',busyN===0)}

async function loadLayerCanvas(l){
  if(l.canvas)return l.canvas;
  const c=newCanvas(D.w,D.h);
  if(l.blob){const bmp=await createImageBitmap(l.blob);c.getContext('2d').drawImage(bmp,l.bx||0,l.by||0);bmp.close()}
  if(!l.thumb)makeThumb(l,c);
  l.canvas=c;return c;
}
function makeThumb(l,src,ox=0,oy=0){
  const s=64/Math.max(D.w,D.h);const t=l.thumb&&l.thumb.width>1?l.thumb:newCanvas(Math.max(1,Math.round(D.w*s)),Math.max(1,Math.round(D.h*s)));
  const x=t.getContext('2d');x.clearRect(0,0,t.width,t.height);x.drawImage(src,ox*s,oy*s,src.width*s,src.height*s);l.thumb=t;
}
function contentBox(c){
  const W=c.width,H=c.height;const d=c.getContext('2d',{willReadFrequently:false}).getImageData(0,0,W,H).data;
  let y0=-1,y1=-1;
  for(let y=0;y<H&&y0<0;y++){const o=y*W*4;for(let x=3;x<W*4;x+=4)if(d[o+x]){y0=y;break}}
  if(y0<0)return null;
  for(let y=H-1;y>=y0&&y1<0;y--){const o=y*W*4;for(let x=3;x<W*4;x+=4)if(d[o+x]){y1=y;break}}
  let x0=W,x1=-1;
  for(let y=y0;y<=y1;y++){const o=y*W*4;for(let x=0;x<x0;x++)if(d[o+x*4+3]){x0=x;break}for(let x=W-1;x>x1;x--)if(d[o+x*4+3]){x1=x;break}}
  return{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
async function encodeLayer(l,c){
  const b=contentBox(c);l.blobKey=null;
  if(!b){l.blob=null;l.bx=0;l.by=0;return}
  if(b.w===c.width&&b.h===c.height){l.blob=await toBlob(c);l.bx=0;l.by=0;return}
  const cr=copyRegion(c,b);l.blob=await toBlob(cr);l.bx=b.x;l.by=b.y;freeCanvas(cr);
}
async function flushActive(){
  const l=act();if(!l||!activeDirty||!l.canvas)return;
  activeDirty=false;
  await encodeLayer(l,l.canvas);
}
function markDirty(){activeDirty=true;scheduleThumb();scheduleSave()}
let thumbT;function scheduleThumb(){clearTimeout(thumbT);thumbT=setTimeout(()=>{const l=act();if(l&&l.canvas){makeThumb(l,l.canvas);updateLayerThumbs()}},450)}

/* ---------- compositing ---------- */
async function srcOf(i){const l=L[i];if(l.canvas)return{img:l.canvas,x:0,y:0,tmp:false};if(!l.blob)return null;const b=await createImageBitmap(l.blob);if(!l.thumb)makeThumb(l,b,l.bx||0,l.by||0);return{img:b,x:l.bx||0,y:l.by||0,tmp:true}}
const dsrc=(x,s)=>x.drawImage(s.img,s.x,s.y);
function rel(s){if(s&&s.tmp&&s.img.close)s.img.close()}
async function compositeRange(i0,i1,target,withBg){
  const x=target.getContext('2d');x.save();x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,target.width,target.height);
  if(withBg&&D.bg!=='transparent'){x.fillStyle=D.bg==='dark'?'#1b1b1f':'#ffffff';x.fillRect(0,0,target.width,target.height)}
  let i=i0;
  while(i<=i1){
    let e=i;while(e+1<=i1&&isClip(e+1))e++;
    const base=L[i];
    if(base.type==='adjust'){if(vis(base))applyAdjTo(target,base);i=e+1;continue}
    if(vis(base)){
      const bs=await srcOf(i);
      if(bs){
        if(e===i){x.globalCompositeOperation=gco(base.blend);x.globalAlpha=opa(base);dsrc(x,bs)}
        else{
          const t=R.tmp,tx=t.getContext('2d');tx.save();tx.globalCompositeOperation='source-over';tx.globalAlpha=1;tx.clearRect(0,0,t.width,t.height);dsrc(tx,bs);
          for(let c=i+1;c<=e;c++){if(!vis(L[c]))continue;const cs=await srcOf(c);if(!cs)continue;tx.globalCompositeOperation=gco(L[c].blend);tx.globalAlpha=opa(L[c]);dsrc(tx,cs);rel(cs)}
          tx.globalCompositeOperation='destination-in';tx.globalAlpha=1;dsrc(tx,bs);tx.restore();
          x.globalCompositeOperation=gco(base.blend);x.globalAlpha=opa(base);x.drawImage(t,0,0);
        }
        rel(bs);
      }
    }
    i=e+1;
  }
  x.restore();
}
function ensureScratch(w,h){if(!R.scratch||R.scratch.width<w||R.scratch.height<h){freeCanvas(R.scratch);R.scratch=newCanvas(Math.max(w,R.scratch?R.scratch.width:0),Math.max(h,R.scratch?R.scratch.height:0))}return R.scratch}
function updateGroupRect(r){
  r=clipRect(r);if(!r)return;
  const g=R.group.getContext('2d');g.save();g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(r.x,r.y,r.w,r.h);
  const {gs,ge}=R;
  const draw=(i)=>{const v=i===A?activeView(r):{img:L[i].canvas,sx:r.x,sy:r.y};g.drawImage(v.img,v.sx,v.sy,r.w,r.h,r.x,r.y,r.w,r.h)};
  if(gs===ge){draw(gs)}
  else{
    draw(gs);
    for(let i=gs+1;i<=ge;i++){if(!vis(L[i]))continue;g.globalCompositeOperation=gco(L[i].blend);g.globalAlpha=opa(L[i]);draw(i)}
    g.globalCompositeOperation='destination-in';g.globalAlpha=1;draw(gs);
  }
  g.restore();
}
function clipRect(r){const x0=Math.max(0,Math.floor(r.x)),y0=Math.max(0,Math.floor(r.y)),x1=Math.min(D.w,Math.ceil(r.x+r.w)),y1=Math.min(D.h,Math.ceil(r.y+r.h));if(x1<=x0||y1<=y0)return null;return{x:x0,y:y0,w:x1-x0,h:y1-y0}}
async function rebuildBelow(){await compositeRange(0,R.gs-1,R.below,true)}
async function rebuildAbove(){
  (R.aboveSegs||[]).forEach(sg=>{if(sg.c&&sg.c!==R.above)freeCanvas(sg.c)});R.aboveSegs=null;
  const s0=R.ge+1,s1=L.length-1;const adj=[];for(let i=s0;i<=s1;i++)if(L[i].type==='adjust')adj.push(i);
  if(!adj.length){await compositeRange(s0,s1,R.above,false);return}
  const segs=[];let a=s0,first=true;
  for(const k of[...adj,s1+1]){const c=first?R.above:newCanvas(D.w,D.h);first=false;await compositeRange(a,k-1,c,false);segs.push({c});if(k<=s1)segs.push({adj:L[k]});a=k+1}
  R.aboveSegs=segs;
}
function drawStack(c){ // menggambar below + group + above pada konteks c (sudah dalam koordinat dokumen)
  const al=act();
  c.drawImage(R.below,0,0);
  if(al&&al.type==='adjust'&&vis(al)){c.save();c.filter=adjFilter(al);c.globalAlpha=opa(al);c.drawImage(R.below,0,0);c.restore()}
  const base=L[R.gs];
  if(base&&vis(base)&&base.type!=='adjust'){c.globalCompositeOperation=gco(base.blend);c.globalAlpha=opa(base);c.drawImage(R.group,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1}
  if(!R.aboveSegs){c.drawImage(R.above,0,0);return}
  for(const sg of R.aboveSegs){
    if(sg.c)c.drawImage(sg.c,0,0);
    else if(sg.adj&&vis(sg.adj)){const cv=c.canvas;const t=ensureC('stack',cv.width,cv.height);t.getContext('2d').drawImage(cv,0,0);c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=opa(sg.adj);c.filter=adjFilter(sg.adj);c.drawImage(t,0,0,cv.width,cv.height,0,0,cv.width,cv.height);c.restore()}
  }
}
async function rebuildAll(){
  setBusy(true,'Memuat…');
  try{
    const [gs,ge]=groupBounds(A);R.gs=gs;R.ge=ge;
    L.forEach((l,i)=>{if((i<gs||i>ge)&&l.canvas){freeCanvas(l.canvas);l.canvas=null}});
    for(let i=gs;i<=ge;i++)await loadLayerCanvas(L[i]);
    await rebuildBelow();await rebuildAbove();
    updateGroupRect({x:0,y:0,w:D.w,h:D.h});
  }finally{setBusy(false)}
  requestRender();renderLayerPanel();memCheck();
}
async function refreshAfterMeta(i,structural){
  if(structural){await rebuildAll();return}
  setBusy(true,'Memuat…');
  try{
    if(i<R.gs)await rebuildBelow();
    else if(i>R.ge)await rebuildAbove();
    else updateGroupRect({x:0,y:0,w:D.w,h:D.h});
  }finally{setBusy(false)}
  requestRender();
}
async function setActive(i){
  if(i===A||busyN||i<0||i>=L.length)return;
  if(TF)commitTransform();
  setBusy(true,'Memuat…');
  try{await flushActive();A=i;await rebuildAll()}finally{setBusy(false)}
}

/* ===================== view / render ===================== */
const view=$('#view');const vctx=view.getContext('2d');
let DPR=Math.min(window.devicePixelRatio||1,1.5);
let M=new DOMMatrix();let flipped=false,rot=0;
let needRender=false;
let checker=null;
function resizeView(){DPR=Math.min(window.devicePixelRatio||1,1.5);view.width=Math.round(innerWidth*DPR);view.height=Math.round(innerHeight*DPR);requestRender()}
function requestRender(){needRender=true}
function fitView(){
  if(!D)return;
  const top=56,bot=64,pad=16,W=innerWidth,H=innerHeight;
  const rw=rot%180?D.h:D.w,rh=rot%180?D.w:D.h;
  const s=Math.min((W-pad*2-50)/rw,(H-top-bot-pad*2)/rh);
  const cx=W/2+20,cy=top+(H-top-bot)/2;
  M=new DOMMatrix().translate(cx,cy).rotate(rot).scale(flipped?-s:s,s).translate(-D.w/2,-D.h/2);
  requestRender();
}
function viewScale(){return Math.hypot(M.a,M.b)}
function toCanvas(x,y){const p=M.inverse().transformPoint(new DOMPoint(x,y));return{x:p.x,y:p.y}}
function render(){
  needRender=false;if(!D)return;
  const c=vctx;c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.fillStyle='#1e1e22';c.fillRect(0,0,view.width,view.height);
  const m=new DOMMatrix().scale(DPR).multiply(M);c.setTransform(m);
  c.imageSmoothingEnabled=viewScale()<2;
  if(D.bg==='transparent'){if(!checker){const p=newCanvas(16,16),x=p.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,16,16);x.fillStyle='#cfcfd4';x.fillRect(0,0,8,8);x.fillRect(8,8,8,8);checker=c.createPattern(p,'repeat')}c.fillStyle=checker;c.fillRect(0,0,D.w,D.h)}
  drawStack(c);
  renderOnion(c);
  c.strokeStyle='#0008';c.lineWidth=1/viewScale();c.strokeRect(0,0,D.w,D.h);
  renderSymGuides(c);renderSelOverlay(c);
  if(typeof renderExtrasOverlay==='function')renderExtrasOverlay(c);
  renderTF(c);
}
function loop(){if(SK&&SK.pending)processStroke(false);if(needRender)render();requestAnimationFrame(loop)}
requestAnimationFrame(loop);
addEventListener('resize',()=>{resizeView();if(D)fitView()});

/* ===================== brush engine ===================== */
let SK=null; // current stroke
let stampCache={key:'',list:[]};
function getBrush(id){const base=BRUSH[id]||(ST.custom||[]).find(c=>c.id===id)||BRUSH.dip_hard;return{...base,...((ST.bOver||{})[id]||{})}}
function shiftHue(hex,deg,light){let [h,s,v]=rgbToHsv(...hexToRgb(hex));h=(h+deg+360)%360;if(light){s*=.5;v=Math.min(1,v*.6+.4)}return rgbToHex(...hsvToRgb(h,s,v))}
function drawStampShape(x,b,res,color,k){
  const r=res/2;const [cr,cg,cb]=hexToRgb(color);const col=a=>`rgba(${cr},${cg},${cb},${a})`;
  const shape=b.shape||'round';
  const soft=(cx,cy,rr,hard)=>{if(hard>=.99){x.fillStyle=color;x.beginPath();x.arc(cx,cy,Math.max(.5,rr-.5),0,7);x.fill()}else{const g=x.createRadialGradient(cx,cy,0,cx,cy,rr);g.addColorStop(0,col(1));g.addColorStop(clamp(hard,0,.98),col(1));g.addColorStop(1,col(0));x.fillStyle=g;x.beginPath();x.arc(cx,cy,rr,0,7);x.fill()}};
  if(shape==='round')soft(r,r,r,b.hard);
  else if(shape==='heart'){x.fillStyle=color;x.beginPath();const s=res/32;x.moveTo(16*s,28*s);x.bezierCurveTo(2*s,18*s,2*s,6*s,9*s,5*s);x.bezierCurveTo(13*s,4.5*s,15.5*s,7*s,16*s,9*s);x.bezierCurveTo(16.5*s,7*s,19*s,4.5*s,23*s,5*s);x.bezierCurveTo(30*s,6*s,30*s,18*s,16*s,28*s);x.fill()}
  else if(shape==='flat'){x.save();x.translate(r,r);x.rotate((b.angle||0)*Math.PI/180);x.scale(1,b.ratio||.3);soft(0,0,r,b.hard);x.restore()}
  else if(shape==='bristle'){const n=Math.round(10+res/3);for(let i=0;i<n;i++){const a=Math.random()*7,d=Math.sqrt(Math.random())*r*.85;soft(r+Math.cos(a)*d*.35,r+Math.sin(a)*d,Math.max(.8,res*(.05+Math.random()*.08)),b.hard)}}
  else if(shape==='hair'){const n=Math.max(3,Math.round(res/3));for(let i=0;i<n;i++){const y=r+(i/(n-1)-.5)*res*.9+(Math.random()-.5)*2;x.globalAlpha=.4+Math.random()*.6;soft(r,y,Math.max(.6,res*.035),1)}x.globalAlpha=1}
  else if(shape==='particle'){const n=Math.round(12+res*.6);for(let i=0;i<n;i++){const a=Math.random()*7,d=Math.sqrt(Math.random())*r*.95;x.globalAlpha=Math.random();x.fillStyle=color;x.beginPath();x.arc(r+Math.cos(a)*d,r+Math.sin(a)*d,Math.max(.5,res*.018),0,7);x.fill()}x.globalAlpha=1}
  else if(shape==='star'){x.fillStyle=color;x.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,d=i%2?r*.22:r*.98;x.lineTo(r+Math.cos(a)*d,r+Math.sin(a)*d)}x.fill();x.fillStyle='rgba(255,255,255,.8)';x.beginPath();x.arc(r,r,r*.15,0,7);x.fill()}
  if(b.grain){x.globalCompositeOperation='destination-out';const cnt=res*res*.55;const ps=Math.max(1,res/40);for(let i=0;i<cnt;i++){x.globalAlpha=Math.random()*b.grain;x.fillRect(Math.random()*res,Math.random()*res,ps,ps)}x.globalCompositeOperation='source-over';x.globalAlpha=1}
}
function buildStamps(b,color,maxSize){
  const res=clamp(Math.ceil(maxSize),2,256);
  const key=JSON.stringify(b)+'|'+color+'|'+res;
  if(stampCache.key===key)return stampCache.list;
  stampCache.list.forEach(freeCanvas);
  const list=[];const n=b.hueJit?8:(b.grain||['bristle','hair','particle'].includes(b.shape))?4:1;
  for(let k=0;k<n;k++){
    const c=newCanvas(res,res),x=c.getContext('2d');
    let col=color;if(b.hueJit)col=shiftHue(color,(k-4)*14,k%3===0);if(b.lighten)col=shiftHue(color,0,true);
    drawStampShape(x,b,res,col,k);list.push(c);
  }
  stampCache={key,list};return list;
}
function styleMargin(b,size){if(!b||!b.style)return 2;if(b.style==='neon')return size*1.2+4;if(b.style==='outline')return Math.max(2,size*.2)+3;if(b.style==='bleed')return size*.35+3;if(b.style==='wcedge')return size*.2+3;return 2}
function beginStroke(p,ev){
  const erase=ST.tool==='eraser';
  const bid=erase?ST.eraserBrushId:ST.brushId;const b=getBrush(bid);
  const isErase=erase||b.erase;
  const l=act();
  const color=rgbToHex(...ST.color);
  const size=curSize();
  SK={b,size,color,erase:isErase,
    op:isErase?'destination-out':(l.alphaLock?'source-atop':(b.op||'source-over')),
    alpha:curOpac()*(isErase?1:ST.alpha),
    path:[],raw:null,sm:null,total:0,dabLen:-1,idx:0,bbox:null,pending:false,start:{x:p.x,y:p.y},
    t0:performance.now(),screenLen:0,lastScreen:{x:ev.clientX,y:ev.clientY},pen:ev.pointerType==='pen',
    shape:null,holdT:null,anchor:{x:ev.clientX,y:ev.clientY},lastT:ev.timeStamp,margin:isErase?2:styleMargin(b,size),lastPos:null};
  SK.stamps=b.pixel?null:buildStamps(b,color,size*1.05);
  SK.vecErase=isErase&&l.type==='vector';
  if(!isErase)pushRecent(color);
  addPoint(p,ev);
}
function samplePressure(ev,dt,d){
  if(SK.pen&&ev.pressure>0)return .15+.85*ev.pressure;
  if(ST.velSize&&dt>0){const sp=(d*viewScale())/dt;return clamp(1.15-sp*.22,.45,1.1)}
  return 1;
}
function addPoint(p,ev){
  const S=SK;
  if(!S.sm){S.sm={x:p.x,y:p.y}}
  else{const a=1-ST.stab*.088;S.sm.x+=(p.x-S.sm.x)*a;S.sm.y+=(p.y-S.sm.y)*a}
  pushPath(S.sm.x,S.sm.y,ev);
  S.raw={x:p.x,y:p.y};
}
function pushPath(x,y,ev){
  const S=SK;const last=S.path[S.path.length-1];
  if(last){const d=Math.hypot(x-last.x,y-last.y);if(d<.05)return;const dt=ev?ev.timeStamp-S.lastT:16;S.total+=d;S.path.push({x,y,p:ev?samplePressure(ev,dt,d):last.p,len:S.total});if(ev)S.lastT=ev.timeStamp}
  else S.path.push({x,y,p:ev?samplePressure(ev,0,0):1,len:0});
  S.pending=true;
}
function interp(len){
  const P=SK.path;let i=SK.idx;
  while(i<P.length-2&&P[i+1].len<len)i++;
  SK.idx=i;
  const a=P[i],b=P[Math.min(i+1,P.length-1)];
  const span=b.len-a.len;const t=span>0?clamp((len-a.len)/span,0,1):0;
  return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,p:a.p+(b.p-a.p)*t};
}
function taperLen(){return(ST.taperForce&&SK.b.taper&&!SK.shape&&!SK.b.pixel)?clamp(SK.size*2.5,6,120):0}
function dabSize(len,p,final){
  let f=p;const tl=taperLen();
  if(tl){f*=Math.min(1,.18+.82*len/tl);if(final)f*=Math.min(1,.18+.82*Math.max(0,SK.total-len)/tl)}
  return SK.size*f;
}
function symPoints(x,y){
  const s=ST.sym;if(!s||s.mode==='none'||!D)return[[x,y,1,0]];
  const cx=s.cx*D.w,cy=s.cy*D.h;const out=[[x,y,1,0]];
  if(s.mode==='v')out.push([2*cx-x,y,-1,0]);
  else if(s.mode==='h')out.push([x,2*cy-y,-1,1]);
  else if(s.mode==='vh'){out.push([2*cx-x,y,-1,0]);out.push([x,2*cy-y,-1,1]);out.push([2*cx-x,2*cy-y,1,2])}
  else if(s.mode==='kal'){const n=s.n||6;const dx=x-cx,dy=y-cy;for(let i=1;i<n;i++){const a=i*2*Math.PI/n,c=Math.cos(a),sn=Math.sin(a);out.push([cx+dx*c-dy*sn,cy+dx*sn+dy*c,1,a])}}
  return out;
}
function stamp(x,y,sz){
  const S=SK,b=S.b,ctx=R.stroke.getContext('2d');
  let ang=0;
  if(b.follow||b.shape==='hair'){if(S.lastPos){const dx=x-S.lastPos.x,dy=y-S.lastPos.y;if(dx*dx+dy*dy>.01)S.dir=Math.atan2(dy,dx)}ang=S.dir||0}
  S.lastPos={x,y};
  if(b.sizeJit)sz*=1-Math.random()*b.sizeJit;
  if(b.scatter){x+=(Math.random()-.5)*2*b.scatter*sz;y+=(Math.random()-.5)*2*b.scatter*sz}
  let a=b.flow;
  if(sz<1&&!b.pixel){a*=Math.max(.05,sz);sz=1}
  for(const [px,py,mir,rotA] of symPoints(x,y)){
    if(b.pixel){const s=Math.max(1,Math.round(sz));const qx=Math.round(px-s/2),qy=Math.round(py-s/2);ctx.globalAlpha=1;ctx.fillStyle=S.color;ctx.fillRect(qx,qy,s,s);growBox(qx,qy,s,s);continue}
    ctx.globalAlpha=a;
    const st=S.stamps[(Math.random()*S.stamps.length)|0];
    let an=ang;if(ST.sym&&ST.sym.mode==='kal')an+=rotA;else if(mir===-1)an=rotA===1?-an:Math.PI-an;
    if(an||b.shape==='star'){if(b.shape==='star')an+=Math.random()*1.6;ctx.save();ctx.translate(px,py);ctx.rotate(an);ctx.drawImage(st,-sz/2,-sz/2,sz,sz);ctx.restore()}
    else ctx.drawImage(st,px-sz/2,py-sz/2,sz,sz);
    const m=S.margin||2;growBox(px-sz/2-m,py-sz/2-m,sz+m*2,sz+m*2);
  }
}
function growBox(x,y,w,h){const S=SK;const b=S.bbox;if(!b)S.bbox={x0:x,y0:y,x1:x+w,y1:y+h};else{if(x<b.x0)b.x0=x;if(y<b.y0)b.y0=y;if(x+w>b.x1)b.x1=x+w;if(y+h>b.y1)b.y1=y+h}
  const f=S.frame;if(!f)S.frame={x0:x,y0:y,x1:x+w,y1:y+h};else{if(x<f.x0)f.x0=x;if(y<f.y0)f.y0=y;if(x+w>f.x1)f.x1=x+w;if(y+h>f.y1)f.y1=y+h}}
function processStroke(final){
  const S=SK;if(!S)return;S.pending=false;
  const P=S.path;if(!P.length)return;
  const tl=taperLen();
  const target=final?S.total:S.total-tl;
  if(S.dabLen<0&&(final||target>=0)){
    const q=P[0];stamp(q.x,q.y,S.total===0?S.size*q.p:dabSize(0,q.p,final));S.dabLen=0;
  }
  if(S.dabLen>=0){
    let guard=0;
    while(guard++<20000){
      const q0=interp(S.dabLen);
      const sz=Math.max(.5,dabSize(S.dabLen,q0.p,final));
      const sp=S.b.pixel?Math.max(.7,sz*.5):Math.max(.35,sz*S.b.spacing);
      const nx=S.dabLen+sp;if(nx>target)break;
      S.dabLen=nx;const q=interp(nx);stamp(q.x,q.y,dabSize(nx,q.p,final));
    }
  }
  if(S.frame&&!S.noRender){const f=S.frame;S.frame=null;updateGroupRect({x:f.x0-1,y:f.y0-1,w:f.x1-f.x0+2,h:f.y1-f.y0+2});requestRender()}
}
function clearStrokeCanvas(){const S=SK;if(S&&S.bbox){const b=S.bbox;R.stroke.getContext('2d').clearRect(b.x0-2,b.y0-2,b.x1-b.x0+4,b.y1-b.y0+4)}}
function cancelStroke(){
  const S=SK;if(!S)return;clearTimeout(S.holdT);
  const b=S.bbox;clearStrokeCanvas();SK=null;
  if(b)updateGroupRect({x:b.x0-2,y:b.y0-2,w:b.x1-b.x0+4,h:b.y1-b.y0+4});
  requestRender();
}
function endStroke(){
  const S=SK;if(!S)return;clearTimeout(S.holdT);
  if(!S.shape&&S.raw&&S.sm){ // catch up stabilizer
    for(let k=0;k<12;k++){const dx=S.raw.x-S.sm.x,dy=S.raw.y-S.sm.y;if(Math.hypot(dx,dy)<.5)break;S.sm.x+=dx*.5;S.sm.y+=dy*.5;pushPath(S.sm.x,S.sm.y,null)}
  }
  processStroke(true);
  if(S.vecErase){vecEraseCommit(S);return}
  commitStroke(S.op,S.alpha);
}
const SC={};
function ensureC(name,w,h){let c=SC[name];if(!c||c.width<w||c.height<h){freeCanvas(c);c=SC[name]=newCanvas(Math.max(w,c?c.width:0,16),Math.max(h,c?c.height:0,16))}const x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.filter='none';x.clearRect(0,0,w,h);return c}
let patCache={};
function patternCanvas(kind,color,size){
  const key=kind+color+Math.round(size);if(patCache.key===key)return patCache.c;
  const p=Math.max(4,Math.round(size/5));let c;
  if(kind==='stripes'){c=newCanvas(1,p*2);const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,1,p)}
  else if(kind==='diag'){c=newCanvas(p*2,p*2);const x=c.getContext('2d');x.strokeStyle=color;x.lineWidth=p*.7;x.beginPath();for(let i=-2;i<=2;i++){x.moveTo(i*p*2,p*2);x.lineTo(i*p*2+p*2,0)}x.stroke()}
  else if(kind==='halftone'){const q=Math.max(4,Math.round(size/6));c=newCanvas(q*2,q*2);const x=c.getContext('2d');x.fillStyle=color;for(const [cx,cy] of[[0,0],[q*2,0],[0,q*2],[q*2,q*2],[q,q]]){x.beginPath();x.arc(cx,cy,q*.42,0,7);x.fill()}}
  else{const q=Math.max(6,Math.round(size/4));c=newCanvas(q*4,q*4);const x=c.getContext('2d');x.fillStyle=color;for(let i=0;i<4;i++)for(let j=0;j<4;j++){x.beginPath();x.arc(i*q+q/2+(j%2)*q/2,j*q+q/2,q*(.18+Math.random()*.25),0,7);x.fill()}}
  patCache={key,c};return c;
}
function strokeSrc(r){
  const S=SK;const b=S&&S.b;const st=b&&!S.erase?b.style:null;const sel=selActive();
  if(!st&&!sel)return{img:R.stroke,sx:r.x,sy:r.y};
  const m=st?Math.ceil(S.margin||2):0;
  const rr={x:r.x-m,y:r.y-m,w:r.w+m*2,h:r.h+m*2};
  const out=ensureC('src',rr.w,rr.h),o=out.getContext('2d');
  const drawMask=(ctx,alpha=1)=>{ctx.globalAlpha=alpha;ctx.drawImage(R.stroke,rr.x,rr.y,rr.w,rr.h,0,0,rr.w,rr.h);ctx.globalAlpha=1};
  if(!st)drawMask(o);
  else if(['stripes','halftone','vintage','diag'].includes(st)){
    drawMask(o);o.globalCompositeOperation='source-in';const pat=o.createPattern(patternCanvas(st,S.color,S.size),'repeat');pat.setTransform(new DOMMatrix().translate(-rr.x,-rr.y));o.fillStyle=pat;o.fillRect(0,0,rr.w,rr.h);o.globalCompositeOperation='source-over';
  }else if(st==='outline'){
    const w=Math.max(1.5,S.size*.18);const t=ensureC('src2',rr.w,rr.h),tx=t.getContext('2d');
    for(let i=0;i<12;i++){const a=i*Math.PI/6;o.drawImage(R.stroke,rr.x,rr.y,rr.w,rr.h,Math.cos(a)*w,Math.sin(a)*w,rr.w,rr.h)}
    drawMask(tx);tx.globalCompositeOperation='source-in';tx.fillStyle='#ffffff';tx.fillRect(0,0,rr.w,rr.h);
    o.drawImage(t,0,0,rr.w,rr.h,0,0,rr.w,rr.h);
  }else if(st==='neon'){
    o.filter=`blur(${Math.max(2,S.size*.5)}px)`;drawMask(o);drawMask(o);o.filter='none';
    const t=ensureC('src2',rr.w,rr.h),tx=t.getContext('2d');drawMask(tx);tx.globalCompositeOperation='source-in';tx.fillStyle='rgba(255,255,255,.9)';tx.fillRect(0,0,rr.w,rr.h);
    o.save();o.globalCompositeOperation='source-over';o.drawImage(t,0,0,rr.w,rr.h,0,0,rr.w,rr.h);o.restore();
  }else if(st==='bleed'){
    o.filter=`blur(${Math.max(1,S.size*.18)}px)`;drawMask(o,.5);o.filter='none';drawMask(o);
  }else if(st==='wcedge'){
    drawMask(o,.55);
    const t=ensureC('src2',rr.w,rr.h),tx=t.getContext('2d');drawMask(tx);tx.globalCompositeOperation='destination-out';tx.filter=`blur(${Math.max(1.5,S.size*.12)}px)`;tx.drawImage(R.stroke,rr.x,rr.y,rr.w,rr.h,0,0,rr.w,rr.h);tx.filter='none';
    o.globalAlpha=.85;o.drawImage(t,0,0,rr.w,rr.h,0,0,rr.w,rr.h);o.globalAlpha=1;
  }
  if(sel){o.globalCompositeOperation='destination-in';o.drawImage(R.sel,rr.x,rr.y,rr.w,rr.h,0,0,rr.w,rr.h);o.globalCompositeOperation='source-over'}
  return{img:out,sx:m,sy:m};
}
function activeView(r){
  const l=act();
  if(TF)return tfView(r);
  if(FXS)return fxView(r);
  if(!SK){return{img:l.canvas,sx:r.x,sy:r.y}}
  const s=ensureScratch(r.w,r.h),x=s.getContext('2d');
  x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,r.w,r.h);
  x.drawImage(l.canvas,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
  const src=strokeSrc(r);
  x.globalCompositeOperation=SK.op;x.globalAlpha=SK.alpha;
  x.drawImage(src.img,src.sx,src.sy,r.w,r.h,0,0,r.w,r.h);
  return{img:s,sx:0,sy:0};
}
function commitStroke(op,alpha){
  const S=SK;const bb=S&&S.bbox;
  if(!bb){SK=null;requestRender();return}
  const r=clipRect({x:bb.x0-2,y:bb.y0-2,w:bb.x1-bb.x0+4,h:bb.y1-bb.y0+4});
  if(!r){SK=null;R.stroke.getContext('2d').clearRect(0,0,D.w,D.h);return}
  const l=act();const ac=l.canvas.getContext('2d');
  const before=copyRegion(l.canvas,r);
  const src=strokeSrc(r);
  ac.save();ac.globalCompositeOperation=op;ac.globalAlpha=alpha;ac.drawImage(src.img,src.sx,src.sy,r.w,r.h,r.x,r.y,r.w,r.h);ac.restore();
  SK=null;
  R.stroke.getContext('2d').clearRect(r.x,r.y,r.w,r.h);
  const after=copyRegion(l.canvas,r);
  pushUndo({t:'px',id:l.id,r,before,after});
  if(l.type==='vector'&&S&&S.b&&typeof vecAddStroke==='function')vecAddStroke(l,S);
  updateGroupRect(r);requestRender();markDirty();
  if(!l.visible)toast('Layer ini sedang disembunyikan');
  timelapseTick();
}
function copyRegion(src,r){const c=newCanvas(r.w,r.h);c.getContext('2d').drawImage(src,r.x,r.y,r.w,r.h,0,0,r.w,r.h);return c}

/* ---------- QuickShape ---------- */
function armHold(ev){
  const S=SK;if(!ST.quick||!S||S.shape||S.b.pixel)return;
  if(Math.hypot(ev.clientX-S.anchor.x,ev.clientY-S.anchor.y)>5||!S.holdT){
    S.anchor={x:ev.clientX,y:ev.clientY};clearTimeout(S.holdT);S.holdT=setTimeout(trySnap,550);
  }
}
function trySnap(){
  const S=SK;if(!S||S.shape)return;
  const P=S.path;if(P.length<4||S.total*viewScale()<40)return;
  const a=P[0],z=P[P.length-1];const chord=Math.hypot(z.x-a.x,z.y-a.y);
  let maxd=0;for(const q of P){const d=chord>0?Math.abs((z.x-a.x)*(a.y-q.y)-(a.x-q.x)*(z.y-a.y))/chord:Math.hypot(q.x-a.x,q.y-a.y);if(d>maxd)maxd=d}
  let shape=null;
  if(chord>S.total*.85&&maxd<Math.max(6/viewScale(),S.total*.07))shape={type:'line',a:{x:a.x,y:a.y},b:{x:z.x,y:z.y}};
  else if(chord<S.total*.22){
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,ar=0;
    for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);ar+=p.x*q.y-q.x*p.y}
    ar=Math.abs(ar)/2;const bw=x1-x0,bh=y1-y0;if(bw<4||bh<4)return;
    const ratio=ar/(bw*bh);
    if(ratio>.86)shape={type:'rect',x0,y0,x1,y1};
    else{let rx=bw/2,ry=bh/2;if(Math.abs(rx-ry)<Math.max(rx,ry)*.15){rx=ry=(rx+ry)/2}shape={type:'ellipse',cx:(x0+x1)/2,cy:(y0+y1)/2,rx,ry}}
  }
  if(!shape)return;
  S.shape=shape;redrawShape();
  if(navigator.vibrate)navigator.vibrate(15);
}
function shapePoints(s){
  if(s.type==='line')return[s.a,s.b];
  if(s.type==='rect')return[{x:s.x0,y:s.y0},{x:s.x1,y:s.y0},{x:s.x1,y:s.y1},{x:s.x0,y:s.y1},{x:s.x0,y:s.y0}];
  const n=Math.max(48,Math.min(360,Math.round((s.rx+s.ry)*.6)));const pts=[];for(let i=0;i<=n;i++){const t=i/n*Math.PI*2;pts.push({x:s.cx+Math.cos(t)*s.rx,y:s.cy+Math.sin(t)*s.ry})}return pts;
}
function redrawShape(){
  const S=SK;const old=S.bbox;clearStrokeCanvas();
  S.bbox=null;S.path=[];S.total=0;S.dabLen=-1;S.idx=0;
  for(const p of shapePoints(S.shape))pushPath(p.x,p.y,null);
  S.path.forEach(p=>p.p=1);
  processStroke(true);
  if(old)updateGroupRect({x:old.x0-2,y:old.y0-2,w:old.x1-old.x0+4,h:old.y1-old.y0+4});
  requestRender();
}

/* ===================== fill ===================== */
function dilate(mask,w,h,r){
  if(r<=0)return mask;
  const tmp=new Uint8Array(w*h),out=new Uint8Array(w*h);
  for(let y=0;y<h;y++){const o=y*w;let cnt=0;for(let x=0;x<=Math.min(r,w-1);x++)cnt+=mask[o+x];for(let x=0;x<w;x++){tmp[o+x]=cnt>0?1:0;const add=x+r+1,rem=x-r;if(add<w)cnt+=mask[o+add];if(rem>=0)cnt-=mask[o+rem]}}
  for(let x=0;x<w;x++){let cnt=0;for(let y=0;y<=Math.min(r,h-1);y++)cnt+=tmp[y*w+x];for(let y=0;y<h;y++){out[y*w+x]=cnt>0?1:0;const add=y+r+1,rem=y-r;if(add<h)cnt+=tmp[add*w+x];if(rem>=0)cnt-=tmp[rem*w+x]}}
  return out;
}
function scanFill(block,w,h,sx,sy){
  const out=new Uint8Array(w*h);const st=[sx,sy];
  while(st.length){
    const y=st.pop(),x0=st.pop();let x=x0;const o=y*w;
    if(block[o+x]||out[o+x])continue;
    while(x>0&&!block[o+x-1]&&!out[o+x-1])x--;
    let up=false,dn=false;
    for(;x<w&&!block[o+x]&&!out[o+x];x++){
      out[o+x]=1;
      if(y>0){const k=o-w+x;if(!block[k]&&!out[k]){if(!up){st.push(x,y-1);up=true}}else up=false}
      if(y<h-1){const k=o+w+x;if(!block[k]&&!out[k]){if(!dn){st.push(x,y+1);dn=true}}else dn=false}
    }
  }
  return out;
}
async function regionAt(p){
  const x=Math.floor(p.x),y=Math.floor(p.y);if(x<0||y<0||x>=D.w||y>=D.h)return null;
  const W=D.w,H=D.h;let refC=act().canvas,tmpBmp=null;
  if(ST.fillRef==='all'){await compositeRange(0,L.length-1,R.tmp,false);refC=R.tmp}
  else if(ST.fillRef==='ref'){const ri=L.findIndex(l=>l.isRef);if(ri<0)toast('Belum ada layer referensi, memakai layer aktif');else if(ri!==A){const t=R.tmp.getContext('2d');t.clearRect(0,0,W,H);if(L[ri].canvas)t.drawImage(L[ri].canvas,0,0);else if(L[ri].blob){tmpBmp=await createImageBitmap(L[ri].blob);t.drawImage(tmpBmp,L[ri].bx||0,L[ri].by||0);tmpBmp.close()}refC=R.tmp}}
  const d=refC.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data;
  const si=(y*W+x)*4;const sa=d[si+3];const sr=d[si]*sa/255,sg=d[si+1]*sa/255,sb=d[si+2]*sa/255;
  const tol=ST.fillTol*2.55;const N=W*H;const barrier=new Uint8Array(N);
  for(let i=0,j=0;i<N;i++,j+=4){const a=d[j+3];const dr=Math.abs(d[j]*a/255-sr),dg=Math.abs(d[j+1]*a/255-sg),db=Math.abs(d[j+2]*a/255-sb),da=Math.abs(a-sa);if(Math.max(dr,dg,db,da)>tol)barrier[i]=1}
  const g=ST.fillGap|0;
  let blk=g>0?dilate(barrier,W,H,g):barrier;
  if(blk[y*W+x])blk=barrier;
  let reg=scanFill(blk,W,H,x,y);
  if(g>0&&blk!==barrier){reg=dilate(reg,W,H,g);for(let i=0;i<N;i++)if(barrier[i])reg[i]=0}
  if(ST.fillExpand)reg=dilate(reg,W,H,1);
  let x0=W,y0=H,x1=-1,y1=-1;
  for(let yy=0;yy<H;yy++){const o=yy*W;for(let xx=0;xx<W;xx++)if(reg[o+xx]){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;if(yy>y1)y1=yy}}
  if(x1<0)return null;
  return{reg,x0,y0,x1,y1};
}
async function doFill(p){
  if(busyN)return;
  const l=act();if(l.type==='adjust'||l.type==='folder'){toast('Pilih layer gambar dulu');return}
  ensureRasterLayer(l);
  setBusy(true,'Mengisi warna…');await raf();
  try{
    const res=await regionAt(p);if(!res)return;const {reg,x0,y0,x1,y1}=res;const W=D.w;
    const bw=x1-x0+1,bh=y1-y0+1;const img=new ImageData(bw,bh);const [cr,cg,cb]=ST.color;const o=img.data;
    for(let yy=0;yy<bh;yy++){const ro=(yy+y0)*W+x0;for(let xx=0;xx<bw;xx++){if(reg[ro+xx]){const k=(yy*bw+xx)*4;o[k]=cr;o[k+1]=cg;o[k+2]=cb;o[k+3]=255}}}
    R.stroke.getContext('2d').putImageData(img,x0,y0);
    SK={bbox:{x0,y0,x1:x1+1,y1:y1+1}};
    commitStroke(l.alphaLock?'source-atop':'source-over',ST.alpha*perOf(ST.brushId).opac);
    pushRecent(rgbToHex(...ST.color));
  }catch(e){console.error(e);toast('Gagal mengisi: '+e.message)}
  finally{setBusy(false)}
}

/* ===================== eyedropper ===================== */
const loupe=$('#loupe'),lc=loupe.querySelector('canvas'),lctx=lc.getContext('2d');
const pk=newCanvas(11,11),pkx=pk.getContext('2d',{willReadFrequently:true});
function pickAt(p,ev){
  const x=Math.floor(p.x),y=Math.floor(p.y);
  pkx.setTransform(1,0,0,1,0,0);pkx.globalAlpha=1;pkx.globalCompositeOperation='source-over';
  pkx.fillStyle=D.bg==='transparent'?'#ffffff':'#000';pkx.fillRect(0,0,11,11);
  pkx.setTransform(1,0,0,1,5-x,5-y);
  drawStack(pkx);
  const px=pkx.getImageData(5,5,1,1).data;
  lctx.imageSmoothingEnabled=false;lctx.clearRect(0,0,110,110);lctx.drawImage(pk,0,0,110,110);
  lctx.strokeStyle='#0004';lctx.lineWidth=1;for(let i=1;i<11;i++){lctx.beginPath();lctx.moveTo(i*10+.5,0);lctx.lineTo(i*10+.5,110);lctx.moveTo(0,i*10+.5);lctx.lineTo(110,i*10+.5);lctx.stroke()}
  lctx.strokeStyle='#fff';lctx.lineWidth=2;lctx.strokeRect(50,50,10,10);
  const hex=rgbToHex(px[0],px[1],px[2]);
  loupe.querySelector('div').textContent=hex.toUpperCase();
  loupe.classList.remove('hidden');
  loupe.style.left=clamp(ev.clientX-60,4,innerWidth-124)+'px';loupe.style.top=clamp(ev.clientY-190,4,innerHeight-150)+'px';
  return[px[0],px[1],px[2]];
}

/* ===================== undo ===================== */
let U=[],RD=[];
function pushUndo(e){U.push(e);RD.length=0;trimUndo();updateURButtons()}
function trimUndo(){
  while(U.length>60)U.shift();
  let canv=0;
  for(let i=U.length-1;i>=0;i--){const e=U[i];if(e.t!=='px')continue;if(e.before instanceof HTMLCanvasElement){canv++;if(canv>12)packEntry(e)}}
}
async function packEntry(e){
  if(e.packing)return;e.packing=true;
  for(const k of['before','after']){const c=e[k];if(c instanceof HTMLCanvasElement){const b=await toBlob(c);e[k]=b;freeCanvas(c)}}
}
async function pieceImg(p){return p instanceof Blob?await createImageBitmap(p):p}
async function applyEntry(e,which){
  if(e.t==='px'){
    const i=L.findIndex(l=>l.id===e.id);if(i<0)return;
    if(i!==A)await setActive(i)
    const img=await pieceImg(e[which]);const ac=act().canvas.getContext('2d');
    ac.save();ac.globalCompositeOperation='source-over';ac.globalAlpha=1;ac.clearRect(e.r.x,e.r.y,e.r.w,e.r.h);ac.drawImage(img,e.r.x,e.r.y);ac.restore();
    if(img.close)img.close();
    if(e.vecBefore!==undefined)act().strokes=which==='before'?e.vecBefore:e.vecAfter;
    updateGroupRect(e.r);requestRender();markDirty();
  }else if(e.t==='meta'){
    const ms=e[which];for(const m of ms){const l=L.find(l=>l.id===m.id);if(l)Object.assign(l,m)}
    await rebuildAll();scheduleSave();
  }else if(e.t==='struct'){
    await restoreSnap(e[which]);scheduleSave();
  }
}
let undoBusy=false;
async function undo(){if(TF){cancelTransform();return}if(undoBusy||busyN||SK||SM||!U.length)return;undoBusy=true;try{const e=U.pop();await applyEntry(e,'before');RD.push(e)}finally{undoBusy=false;updateURButtons();renderLayerPanel()}}
async function redo(){if(undoBusy||busyN||SK||SM||TF||!RD.length)return;undoBusy=true;try{const e=RD.pop();await applyEntry(e,'after');U.push(e)}finally{undoBusy=false;updateURButtons();renderLayerPanel()}}
function updateURButtons(){for(const id of['#bUndo','#fUndo'])$(id).style.opacity=U.length?1:.35;for(const id of['#bRedo','#fRedo'])$(id).style.opacity=RD.length?1:.35}
function copyThumb(t){if(!t)return null;const c=newCanvas(t.width,t.height);c.getContext('2d').drawImage(t,0,0);return c}
async function snap(){await flushActive();return{activeId:act().id,folders:JSON.parse(JSON.stringify(D.folders||[])),layers:L.map(l=>({...metaOf(l),strokes:l.strokes||null,blob:l.blob,blobKey:l.blobKey,bx:l.bx||0,by:l.by||0,thumb:copyThumb(l.thumb)}))}}
async function restoreSnap(s){
  L.forEach(l=>{if(l.canvas)freeCanvas(l.canvas)});
  L=s.layers.map(m=>({...m,blobKey:null,thumb:copyThumb(m.thumb),canvas:null}));D.folders=JSON.parse(JSON.stringify(s.folders||[]));
  A=Math.max(0,L.findIndex(l=>l.id===s.activeId));activeDirty=false;
  await rebuildAll();
}
async function structOp(fn){
  if(busyN||SK)return;
  if(TF)commitTransform();
  setBusy(true,'Memproses…');
  try{const before=await snap();const ok=await fn();if(ok===false){return}fixFolders();const after=await snap();pushUndo({t:'struct',before,after});await rebuildAll();scheduleSave()}
  catch(e){console.error(e);toast('Gagal: '+e.message)}
  finally{setBusy(false);renderLayerPanel()}
}
async function metaOp(i,changes,structural){
  const l=L[i];const before=[metaOf(l)];Object.assign(l,changes);const after=[metaOf(l)];
  pushUndo({t:'meta',before,after});scheduleSave();
  await refreshAfterMeta(i,structural);renderLayerPanel();
}

/* ===================== layer operations ===================== */
async function addLayer(){await structOp(async()=>{const l=mkLayer(newLayerName());l.folder=folderOfNew();L.splice(A+1,0,l);A=A+1})}
function newLayerName(){let n=L.length+1;while(L.some(l=>l.name==='Layer '+n))n++;return'Layer '+n}
async function deleteLayer(){
  if(L.length===1){await clearLayer();return}
  if(!await confirmBox('Hapus layer "'+act().name+'"?','Hapus'))return;
  await structOp(async()=>{const l=L[A];if(l.canvas)freeCanvas(l.canvas);L.splice(A,1);A=Math.max(0,A-1);activeDirty=false})
}
async function dupLayer(){await structOp(async()=>{const s=L[A];const l={...mkLayer(s.name+' salinan'),...metaOf(s),id:uid(),name:s.name+' salinan',isRef:false,strokes:s.strokes||null,blob:s.blob,blobKey:s.blobKey,bx:s.bx||0,by:s.by||0,thumb:copyThumb(s.thumb)};L.splice(A+1,0,l);A=A+1})}
async function moveLayer(dir){const j=A+dir;if(j<0||j>=L.length)return;await structOp(async()=>{const me=L[A],nb=L[j];if(nb.folder&&nb.folder!==me.folder&&me.folder!==nb.folder){me.folder=nb.folder}else if(me.folder&&nb.folder!==me.folder){me.folder=null;return}[L[A],L[j]]=[L[j],L[A]];A=j})}
async function mergeDown(){
  if(A===0){toast('Tidak ada layer di bawahnya');return}
  await structOp(async()=>{
    const top=L[A],low=L[A-1];
    const c=newCanvas(D.w,D.h),x=c.getContext('2d');
    if(low.canvas)x.drawImage(low.canvas,0,0);else if(low.blob){const b=await createImageBitmap(low.blob);x.drawImage(b,low.bx||0,low.by||0);b.close()}
    if(low.type==='adjust'){toast('Tidak bisa menggabung ke adjustment layer');return false}
    if(top.type==='adjust'){if(vis(top)){const t=copyRegion(c,{x:0,y:0,w:D.w,h:D.h});x.clearRect(0,0,D.w,D.h);x.drawImage(t,0,0);x.globalAlpha=opa(top);x.filter=adjFilter(top);x.drawImage(t,0,0);x.filter='none';x.globalAlpha=1;freeCanvas(t)}}
    const lowAlpha=top.clip?copyRegion(c,{x:0,y:0,w:D.w,h:D.h}):null;
    if(top.type!=='adjust'&&vis(top)){x.globalCompositeOperation=gco(top.blend);x.globalAlpha=top.opacity;x.drawImage(top.canvas||(await loadLayerCanvas(top)),0,0)}
    if(lowAlpha){x.globalCompositeOperation='destination-in';x.globalAlpha=1;x.drawImage(lowAlpha,0,0);freeCanvas(lowAlpha)}
    if(low.type==='vector'){low.type='raster';low.strokes=null}
    await encodeLayer(low,c);makeThumb(low,c);freeCanvas(c);
    if(low.canvas){freeCanvas(low.canvas);low.canvas=null}
    if(top.canvas)freeCanvas(top.canvas);
    L.splice(A,1);A=A-1;activeDirty=false;
  })
}
async function clearLayer(){
  const l=act();if(!l.canvas)return;
  const r={x:0,y:0,w:D.w,h:D.h};const before=copyRegion(l.canvas,r);
  l.canvas.getContext('2d').clearRect(0,0,D.w,D.h);
  pushUndo({t:'px',id:l.id,r,before,after:newCanvas(D.w,D.h)});
  updateGroupRect(r);requestRender();markDirty();
}
async function importImageLayer(file){
  await structOp(async()=>{
    const bmp=await createImageBitmap(file);
    const s=Math.min(1,D.w/bmp.width,D.h/bmp.height);const w=bmp.width*s,h=bmp.height*s;
    const c=newCanvas(D.w,D.h);c.getContext('2d').drawImage(bmp,(D.w-w)/2,(D.h-h)/2,w,h);bmp.close();
    const l=mkLayer(file.name?file.name.replace(/\.[^.]+$/,'').slice(0,24):'Gambar');await encodeLayer(l,c);makeThumb(l,c);freeCanvas(c);
    L.splice(A+1,0,l);A=A+1;
  })
}
async function layerFromCanvas(){
  await structOp(async()=>{
    await compositeRange(0,L.length-1,R.tmp,false);
    const l=mkLayer('Dari kanvas');await encodeLayer(l,R.tmp);makeThumb(l,R.tmp);L.splice(A+1,0,l);A=A+1;
  })
}

/* ===================== timelapse snapshots ===================== */
let tlCount=0;
async function timelapseTick(){
  if(!D)return;tlCount++;if(tlCount%8!==0)return;
  if((D.tlN||0)>=3000)return;
  const s=480/Math.max(D.w,D.h),c=compositeSmall(s,true);
  const b=await toBlob(c,'image/jpeg',.75);freeCanvas(c);
  if(b&&D){const n=D.tlN||0;D.tlN=n+1;DB.tput(D.id+':'+String(n).padStart(5,'0'),b).catch(()=>{})}
}
function compositeSmall(s,withBg){
  const c=newCanvas(Math.round(D.w*s),Math.round(D.h*s)),x=c.getContext('2d');
  if(withBg){x.fillStyle=D.bg==='dark'?'#1b1b1f':'#ffffff';x.fillRect(0,0,c.width,c.height)}
  x.scale(s,s);drawStack(x);return c;
}

/* ===================== save / load ===================== */
let saveT,saving=false,saveAgain=false;
function scheduleSave(){clearTimeout(saveT);saveT=setTimeout(saveDoc,2000)}
async function saveDoc(force){
  if(!D)return;
  if(!force&&(SK||busyN)){scheduleSave();return}
  if(saving&&force){while(saving)await sleep(50)}
  if(saving){saveAgain=true;return}
  saving=true;
  try{
    await flushActive();
    const th=compositeSmall(320/Math.max(D.w,D.h),true);
    for(const l of L){if(l.blob&&!l.blobKey){const k=uid();await DB.bput(k,l.blob);l.blobKey=k}}
    const keys=new Set(L.map(l=>l.blobKey).filter(Boolean));
    if(typeof animPersist==='function')await animPersist(keys);
    const rec={id:D.id,name:D.name,w:D.w,h:D.h,bg:D.bg,created:D.created,updated:Date.now(),thumb:await toBlob(th,'image/jpeg',.8),activeId:act().id,tlN:D.tlN||0,
      layers:L.map(l=>({...metaOf(l),strokes:l.strokes||null,blobKey:l.blobKey,bx:l.bx||0,by:l.by||0})),folders:D.folders||[],anim:typeof animSaveState==='function'?animSaveState():null};
    freeCanvas(th);
    await DB.put(rec);
    const gone=[...(D.savedKeys||[])].filter(k=>!keys.has(k));if(gone.length)await DB.bdel(gone);
    D.savedKeys=keys;
  }catch(e){console.error(e);toast('Gagal menyimpan: '+e.message)}
  finally{saving=false;if(saveAgain){saveAgain=false;scheduleSave()}}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&D){clearTimeout(saveT);saveDoc(true)}});

async function openDoc(rec){
  setBusy(true,'Membuka…');
  D={id:rec.id,name:rec.name,w:rec.w,h:rec.h,bg:rec.bg,created:rec.created||Date.now(),tlN:rec.tlN||0,folders:rec.folders||[],savedKeys:new Set(rec.layers.map(l=>l.blobKey).filter(Boolean))};
  L=[];for(const m of rec.layers){L.push({...m,blob:m.blobKey?await DB.bget(m.blobKey)||null:null,thumb:null,canvas:null})}
  await animLoad(rec);
  if(AN)for(const f of AN.frames)if(f.layers)for(const l of f.layers)if(l.blobKey)D.savedKeys.add(l.blobKey);
  if(AN&&AN.audio&&AN.audio.key)D.savedKeys.add(AN.audio.key);
  setBusy(false);
  if(!L.length)L=[mkLayer('Layer 1')];
  A=Math.max(0,L.findIndex(l=>l.id===rec.activeId));
  U=[];RD=[];activeDirty=false;tlCount=0;resetSel();
  for(const k of['below','above','group','tmp','stroke'])freeCanvas(R[k]);
  R.below=newCanvas(D.w,D.h);R.above=newCanvas(D.w,D.h);R.group=newCanvas(D.w,D.h);R.tmp=newCanvas(D.w,D.h);R.stroke=newCanvas(D.w,D.h);
  $('#gallery').classList.add('hidden');$('#editor').classList.remove('hidden');
  flipped=false;rot=0;resizeView();fitView();
  await rebuildAll();updateURButtons();refreshToolUI();animUI();
}
async function closeDoc(){
  if(!D)return;closeSheet();
  if(SK)cancelStroke();if(TF)commitTransform();if(SM)smUp(false);resetSel();freeCanvas(R.sel);R.sel=null;animStop();
  setBusy(true,'Menyimpan…');clearTimeout(saveT);await saveDoc(true);setBusy(false);
  L.forEach(l=>{if(l.canvas)freeCanvas(l.canvas)});
  for(const k of['below','above','group','tmp','stroke','scratch']){freeCanvas(R[k]);R[k]=null}
  U.forEach(e=>{if(e.t==='px'){freeCanvas(e.before instanceof HTMLCanvasElement?e.before:null);freeCanvas(e.after instanceof HTMLCanvasElement?e.after:null)}});
  U=[];RD=[];D=null;L=[];AN=null;anOnionCache={};animUI();
  $('#editor').classList.add('hidden');$('#gallery').classList.remove('hidden');
  renderGallery();
}

async function createDoc(w,h,bg){
  const id=uid();const l=mkLayer('Layer 1');
  const rec={id,name:'Karya '+new Date().toLocaleDateString('id-ID',{day:'numeric',month:'short'})+' '+new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}),w,h,bg,created:Date.now(),updated:Date.now(),thumb:null,activeId:l.id,layers:[{...metaOf(l),blobKey:null}],tlN:0};
  await DB.put(rec);await openDoc(rec);
}

/* ---------- project export/import ---------- */
async function exportProject(rec){
  setBusy(true,'Menyiapkan file…');
  try{rec=await recWithBlobs(rec);
    const out={app:'kanvas-adik',v:1,name:rec.name,w:rec.w,h:rec.h,bg:rec.bg,activeId:rec.activeId,layers:[]};
    for(const l of rec.layers){out.layers.push({...l,blob:l.blob?await blobToDataURL(l.blob):null})}
    download(new Blob([JSON.stringify(out)],{type:'application/json'}),safeName(rec.name)+'.kanvas');
  }finally{setBusy(false)}
}
function safeName(s){return(s||'karya').replace(/[^\p{L}\p{N} _.-]/gu,'').trim()||'karya'}
async function importProject(file){
  try{
    const j=JSON.parse(await file.text());if(j.app!=='kanvas-adik')throw new Error('Bukan file Kanvas Adik');
    const layers=[];for(const l of j.layers){const {blob,...m}=l;let blobKey=null;if(blob){blobKey=uid();await DB.bput(blobKey,await dataURLToBlob(blob))}layers.push({...m,blobKey})}
    const rec={id:uid(),name:j.name+' (impor)',w:j.w,h:j.h,bg:j.bg,created:Date.now(),updated:Date.now(),thumb:null,activeId:j.activeId,layers,tlN:0};
    await DB.put(rec);toast('Proyek diimpor');renderGallery();
  }catch(e){toast('Gagal impor: '+e.message)}
}
async function exportPNG(transparent){
  setBusy(true,'Membuat PNG…');
  try{
    await compositeRange(0,L.length-1,R.tmp,!transparent);
    if(!transparent&&ST.paper&&ST.paper.exp&&ST.paper.kind!=='none')drawPaper(R.tmp.getContext('2d'),D.w,D.h,Math.max(1,Math.min(D.w,D.h)/1500));
    const b=await toBlob(R.tmp);download(b,safeName(D.name)+(transparent?'-transparan':'')+'.png');
  }finally{setBusy(false)}
}

/* ===================== memory check ===================== */
let memWarned=false;
function memMB(){if(!D)return 0;const px=D.w*D.h*4;let n=6+(R.ge-R.gs);let undoPx=0;U.forEach(e=>{if(e.t==='px'&&e.before instanceof HTMLCanvasElement)undoPx+=e.r.w*e.r.h*8});return Math.round((px*n+undoPx)/1e6)}
function memCheck(){const mb=memMB();if(mb>360&&!memWarned){memWarned=true;toast('Memori mulai berat (±'+mb+' MB). Simpan berkala, dan hindari kanvas lebih besar.',4000)}}

/* ===================== input ===================== */
const ptrs=new Map();
let gest=null;      // {mode:'pinch', maxMove, t0, n}
let strokePid=null,ignored=new Set();
let pickPid=null,fillPid=null,fillStart=null,toolPid=null,toolT0=0;
let panKey=false,mousePan=null;
view.addEventListener('pointerdown',e=>{
  if(!D)return;pcap(view,e.pointerId);
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY});
  if(e.pointerType==='mouse'&&(e.button===1||e.button===2||panKey)){mousePan={x:e.clientX,y:e.clientY,id:e.pointerId};return}
  const n=ptrs.size;
  if(n===1){
    if(busyN)return;
    const p=toCanvas(e.clientX,e.clientY);
    if(act().type==='adjust'&&['brush','eraser','smudge','fill','transform'].includes(ST.tool)){toast('Ini adjustment layer. Pilih layer gambar untuk menggambar.');return}
    if(ST.tool==='brush'||ST.tool==='eraser'){strokePid=e.pointerId;beginStroke(p,e)}
    else if(ST.tool==='picker'){pickPid=e.pointerId;ST._pk=pickAt(p,e)}
    else if(ST.tool==='fill'){fillPid=e.pointerId;fillStart={x:e.clientX,y:e.clientY,p}}
    else if(TOOLH[ST.tool]){toolPid=e.pointerId;toolT0=performance.now();TOOLH[ST.tool].down(p,e)}
  }else{
    if(toolPid!=null){const h=TOOLH[ST.tool];const ag=h&&h.age?h.age():null;if(!ag||performance.now()-ag.t0<260||ag.len<30||n>2){h&&h.cancel();toolPid=null}else{ignored.add(e.pointerId);return}}
    if(SK&&strokePid!=null){
      const age=performance.now()-SK.t0;
      if(age<220||SK.screenLen<26||n>2){cancelStroke();strokePid=null}
      else{ignored.add(e.pointerId);return}
    }
    if(pickPid!=null){pickPid=null;loupe.classList.add('hidden')}
    fillPid=null;
    if(!gest)gest={t0:performance.now(),maxMove:0,n};
    gest.n=Math.max(gest.n,n);
    gest.prev=pinchState();
  }
});
function pinchState(){const a=[...ptrs.entries()].filter(([id])=>!ignored.has(id)).map(([,v])=>v);if(a.length<2)return null;const [p,q]=a;return{mx:(p.x+q.x)/2,my:(p.y+q.y)/2,d:Math.hypot(p.x-q.x,p.y-q.y)}}
view.addEventListener('pointermove',e=>{
  const pt=ptrs.get(e.pointerId);if(!pt)return;
  pt.x=e.clientX;pt.y=e.clientY;
  if(mousePan&&mousePan.id===e.pointerId){M=new DOMMatrix().translate(e.clientX-mousePan.x,e.clientY-mousePan.y).multiply(M);mousePan.x=e.clientX;mousePan.y=e.clientY;requestRender();return}
  if(gest){
    gest.maxMove=Math.max(gest.maxMove,Math.hypot(pt.x-pt.sx,pt.y-pt.sy));
    const s=pinchState();
    if(s&&gest.prev){
      let k=gest.prev.d>0?s.d/gest.prev.d:1;const sc=viewScale();k=clamp(sc*k,.03,40)/sc;
      M=new DOMMatrix().translate(s.mx,s.my).scale(k).translate(-gest.prev.mx,-gest.prev.my).multiply(M);
      gest.prev=s;requestRender();
    }
    return;
  }
  if(e.pointerId===strokePid&&SK){
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    for(const ce of (evs.length?evs:[e])){
      SK.screenLen+=Math.hypot(ce.clientX-SK.lastScreen.x,ce.clientY-SK.lastScreen.y);SK.lastScreen={x:ce.clientX,y:ce.clientY};
      const p=toCanvas(ce.clientX,ce.clientY);
      if(ST.ruler!=='off'&&!SK.erase){SK._rp=p;continue}
      if(SK.shape){if(SK.shape.type==='line'){SK.shape.b=p;redrawShape()}}
      else addPoint(p,ce);
    }
    if(SK._rp){rulerUpdate(SK._rp);SK._rp=null}
    else if(ST.ruler==='off')armHold(e);
  }else if(e.pointerId===pickPid){ST._pk=pickAt(toCanvas(e.clientX,e.clientY),e)}
  else if(e.pointerId===toolPid&&TOOLH[ST.tool]){const evs=e.getCoalescedEvents&&ST.tool==='smudge'?e.getCoalescedEvents():[e];for(const ce of(evs.length?evs:[e]))TOOLH[ST.tool].move(toCanvas(ce.clientX,ce.clientY),ce)}
});
function endPtr(e,cancel){
  const pt=ptrs.get(e.pointerId);ptrs.delete(e.pointerId);ignored.delete(e.pointerId);
  if(mousePan&&mousePan.id===e.pointerId){mousePan=null;return}
  if(e.pointerId===strokePid){strokePid=null;if(SK){if(cancel)cancelStroke();else endStroke()}}
  if(e.pointerId===pickPid){pickPid=null;loupe.classList.add('hidden');if(!cancel&&ST._pk){ST.color=ST._pk;ST.alpha=1;pushRecent(rgbToHex(...ST.color));refreshToolUI();saveST()}}
  if(e.pointerId===toolPid){toolPid=null;const h=TOOLH[ST.tool];if(h)h.up(cancel)}
  if(e.pointerId===fillPid){fillPid=null;if(!cancel&&pt&&Math.hypot(pt.x-fillStart.x,pt.y-fillStart.y)<12)doFill(fillStart.p)}
  if(gest){
    if(ptrs.size===0){
      const dt=performance.now()-gest.t0;
      if(!cancel&&dt<320&&gest.maxMove<18){if(gest.n===2)undo();else if(gest.n>=3)redo()}
      gest=null;
    }else gest.prev=pinchState();
  }
}
view.addEventListener('pointerup',e=>endPtr(e,false));
view.addEventListener('pointercancel',e=>endPtr(e,true));
view.addEventListener('contextmenu',e=>e.preventDefault());
view.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||!e.shiftKey){const k=Math.exp(-e.deltaY*.0015);const sc=viewScale();const kk=clamp(sc*k,.03,40)/sc;M=new DOMMatrix().translate(e.clientX,e.clientY).scale(kk).translate(-e.clientX,-e.clientY).multiply(M)}else{M=new DOMMatrix().translate(-e.deltaY,0).multiply(M)}requestRender()},{passive:false});
addEventListener('keydown',e=>{
  if(!D||e.target.tagName==='INPUT')return;
  if(e.code==='Space')panKey=true;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo()}
  else if(e.key==='b')pickTool('brush');else if(e.key==='e')pickTool('eraser');else if(e.key==='g')pickTool('fill');else if(e.key==='i')pickTool('picker');else if(e.key==='Enter'&&TF)commitTransform();else if(e.key==='Escape'){if(TF)cancelTransform();else if(SEL.on)deselect()}
});
addEventListener('keyup',e=>{if(e.code==='Space')panKey=false});

/* ===================== UI: tools, sliders ===================== */
function setTool(t){ST.tool=t;refreshToolUI();saveST()}
function refreshToolUI(){
  document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===ST.tool));
  const other=!['brush','eraser'].includes(ST.tool);const tl=TOOL_LIST.find(t=>t[0]===ST.tool);
  const tb=$('#toolsBtn');if(tb){tb.classList.toggle('on',other);tb.querySelector('use').setAttribute('href','#'+(other&&tl?tl[2]:'i-grid'))}
  const bid=ST.tool==='eraser'?ST.eraserBrushId:ST.brushId;
  $('#brushBtn').textContent=ST.tool==='smudge'?'Smudge':(ST.tool==='eraser'?'Hapus: ':'')+getBrush(bid).name;
  updateTopIcons();
  $('#swatch').style.background=`rgba(${ST.color.join(',')},${ST.alpha})`;
  updSlider($('#sSize'),sizeToPos(curSize()),Math.round(curSize()*10)/10+'');
  updSlider($('#sOpac'),curOpac(),Math.round(curOpac()*100)+'%');
  renderToolOpts();
}
const sizeToPos=s=>Math.log(s/0.5)/Math.log(300);
const posToSize=p=>Math.round(0.5*Math.pow(300,p)*10)/10;
function updSlider(el,pos,txt){el.querySelector('.fill').style.height=clamp(pos,0,1)*100+'%';el.querySelector('.lbl').textContent=txt}
function bindVS(el,onPos){
  let active=false;
  const f=e=>{const r=el.getBoundingClientRect();onPos(clamp(1-(e.clientY-r.top)/r.height,0,1))};
  el.addEventListener('pointerdown',e=>{active=true;pcap(el,e.pointerId);f(e)});
  el.addEventListener('pointermove',e=>{if(active)f(e)});
  el.addEventListener('pointerup',()=>{active=false;saveST()});el.addEventListener('pointercancel',()=>{active=false});
}
bindVS($('#sSize'),p=>{setCurSize(clamp(posToSize(p),.5,300));refreshToolUI()});
bindVS($('#sOpac'),p=>{setCurOpac(Math.max(.01,Math.round(p*100)/100));refreshToolUI()});
document.querySelectorAll('[data-tool]').forEach(b=>b.addEventListener('click',()=>{if(ST.tool===b.dataset.tool&&(ST.tool==='brush'||ST.tool==='eraser'))openBrushSheet();else pickTool(b.dataset.tool)}));
$('#toolsBtn').onclick=openToolsSheet;$('#bRuler').onclick=openRulerSheet;$('#bFx').onclick=openFxSheet;
const TOOL_OPTS={
 fill(el){
  el.innerHTML=`<label>Toleransi <input type="range" min="0" max="100" value="${ST.fillTol}" id="oTol"><b id="oTolV">${ST.fillTol}</b></label>
  <label>Tutup celah <input type="range" min="0" max="10" value="${ST.fillGap}" id="oGap" style="width:80px"><b id="oGapV">${ST.fillGap}</b></label>
  <label>Acuan <select id="oRef"><option value="layer">Layer aktif</option><option value="all">Semua layer</option><option value="ref">Layer referensi</option></select></label>
  <label><input type="checkbox" id="oExp" ${ST.fillExpand?'checked':''}> Perluas 1 px</label>`;
  $('#oRef').value=ST.fillRef;
  $('#oTol').oninput=e=>{ST.fillTol=+e.target.value;$('#oTolV').textContent=ST.fillTol;saveST()};
  $('#oGap').oninput=e=>{ST.fillGap=+e.target.value;$('#oGapV').textContent=ST.fillGap;saveST()};
  $('#oRef').onchange=e=>{ST.fillRef=e.target.value;saveST()};
  $('#oExp').onchange=e=>{ST.fillExpand=e.target.checked;saveST()};
 },
 select(el){
  const c=(g,v,l,cur)=>`<button class="chip ${cur===v?'on':''}" data-${g}="${v}">${l}</button>`;
  el.innerHTML=`<div class="chips">${c('sm','rect','Kotak',ST.selMode)}${c('sm','lasso','Lasso',ST.selMode)}${c('sm','wand','Tongkat ajaib',ST.selMode)}</div>
  <div class="chips">${c('so','replace','Baru',ST.selOp)}${c('so','add','Tambah',ST.selOp)}${c('so','sub','Kurangi',ST.selOp)}</div>
  <div class="chips"><button class="chip" id="sAll">Semua</button><button class="chip" id="sInv">Balik</button><button class="chip" id="sNone">Batal pilih</button>
  ${SEL.on?'<button class="chip" id="sClr">Hapus isi</button><button class="chip" id="sFill">Isi warna</button><button class="chip" id="sTf">Transform</button>':''}</div>
  ${ST.selMode==='wand'?'<div class="muted">Tongkat ajaib memakai toleransi, celah, dan acuan dari Ember Cat.</div>':''}`;
  el.querySelectorAll('[data-sm]').forEach(b=>b.onclick=()=>{ST.selMode=b.dataset.sm;saveST();renderToolOpts()});
  el.querySelectorAll('[data-so]').forEach(b=>b.onclick=()=>{ST.selOp=b.dataset.so;saveST();renderToolOpts()});
  $('#sAll').onclick=selectAll;$('#sInv').onclick=selInvert;$('#sNone').onclick=deselect;
  if(SEL.on){$('#sClr').onclick=selClearContent;$('#sFill').onclick=selFillColor;$('#sTf').onclick=()=>pickTool('transform')}
 },
 transform(el){
  if(!TF){el.innerHTML='';return}
  el.innerHTML=`<div class="chips"><button class="chip on" id="tOk">✓ Selesai</button><button class="chip" id="tNo">Batal</button><button class="chip" id="tH">Balik ↔</button><button class="chip" id="tV">Balik ↕</button><button class="chip" id="tR">Reset</button></div>
  <div class="muted">Geser untuk memindah · tarik sudut untuk mengubah ukuran · tarik bulatan atas untuk memutar</div>`;
  $('#tOk').onclick=commitTransform;$('#tNo').onclick=cancelTransform;
  $('#tH').onclick=()=>{TF.fh=!TF.fh;tfFrame()};$('#tV').onclick=()=>{TF.fv=!TF.fv;tfFrame()};
  $('#tR').onclick=()=>{Object.assign(TF,{cx:TF.box.x+TF.box.w/2,cy:TF.box.y+TF.box.h/2,sx:1,sy:1,rot:0,fh:false,fv:false});tfFrame()};
 },
};
function renderToolOpts(){
  const el=$('#toolopts');const f=TOOL_OPTS[ST.tool];
  if(!f||!D){el.classList.add('hidden');return}
  el.classList.remove('hidden');f(el);if(!el.innerHTML.trim())el.classList.add('hidden');
}
function pushRecent(hex){ST.recent=[hex,...ST.recent.filter(c=>c!==hex)].slice(0,12);saveST()}

/* top bar */
$('#bBack').onclick=()=>closeDoc();
$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#fUndo').onclick=e=>{if(!urDragged)undo()};$('#fRedo').onclick=e=>{if(!urDragged)redo()};
$('#bFlip').onclick=()=>{const c=new DOMPoint(innerWidth/2,innerHeight/2);M=new DOMMatrix().translate(c.x,c.y).scale(-1,1).translate(-c.x,-c.y).multiply(M);flipped=!flipped;$('#bFlip').classList.toggle('on',flipped);requestRender()};
$('#bRot').onclick=()=>{const c=new DOMPoint(innerWidth/2,innerHeight/2);M=new DOMMatrix().translate(c.x,c.y).rotate(90).translate(-c.x,-c.y).multiply(M);rot=(rot+90)%360;requestRender()};
$('#bFit').onclick=()=>{fitView()};
$('#bHide').onclick=()=>{document.body.classList.add('hideui');$('#showUI').classList.remove('hidden')};
$('#showUI').onclick=()=>{document.body.classList.remove('hideui');$('#showUI').classList.add('hidden')};
$('#bLayers').onclick=()=>openLayerSheet();
$('#swatchBtn').onclick=()=>openColorSheet();
$('#brushBtn').onclick=()=>openBrushSheet();
$('#bMenu').onclick=()=>openMenuSheet();

/* floating undo/redo drag */
let urDragged=false;
(function(){
  const el=$('#floatUR');let st=null;
  const place=()=>{const p=ST.urPos||{x:innerWidth-130,y:innerHeight-250};el.style.left=clamp(p.x,4,innerWidth-120)+'px';el.style.top=clamp(p.y,50,innerHeight-120)+'px'};
  el.addEventListener('pointerdown',e=>{st={x:e.clientX,y:e.clientY,ox:el.offsetLeft,oy:el.offsetTop,t:setTimeout(()=>{if(st)st.drag=true},350)};urDragged=false});
  el.addEventListener('pointermove',e=>{if(!st)return;const dx=e.clientX-st.x,dy=e.clientY-st.y;if(!st.drag&&Math.hypot(dx,dy)>12)st.drag=true;if(st.drag){if(!st.cap){pcap(el,e.pointerId);st.cap=1}urDragged=true;ST.urPos={x:st.ox+dx,y:st.oy+dy};place()}});
  const end=()=>{if(st){clearTimeout(st.t);if(st.drag)saveST()}st=null;setTimeout(()=>urDragged=false,50)};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  addEventListener('resize',place);window._placeUR=place;
})();

/* ===================== sheets ===================== */
let sheetOpen=null;
function openSheet(title,html,onMount,key){
  closeSheet();
  const host=$('#sheetHost');
  host.innerHTML=`<div class="sheet" id="sheet"><div class="grab"></div><h3><span>${title}</span><button class="ib" id="shClose"><svg><use href="#i-down"/></svg></button></h3>${html}</div>`;
  $('#scrim').classList.remove('hidden');sheetOpen=key||title;
  $('#shClose').onclick=closeSheet;
  onMount&&onMount($('#sheet'));
}
function closeSheet(){$('#sheetHost').innerHTML='';$('#scrim').classList.add('hidden');sheetOpen=null}
$('#scrim').onclick=closeSheet;

/* brush sheet */
const previewCache={};
function brushPreview(b){
  const key=JSON.stringify(b);if(previewCache[key])return previewCache[key];
  const c=newCanvas(300,72);
  const saveSK=SK,saveStroke=R.stroke,saveSym=ST.sym,saveSel=SEL.on;
  R.stroke=c;ST.sym={mode:'none'};SEL.on=false;
  try{
    const size=b.pixel?3:Math.min(b.size,['air','air_particle','wc_mix','halftone','vintage','stripes','diag'].includes(b.id)?34:b.style==='neon'?8:18);
    SK={b,size,color:'#202024',stamps:null,path:[],total:0,dabLen:-1,idx:0,bbox:null,shape:null,pen:false,erase:false,margin:styleMargin(b,size)};
    SK.stamps=b.pixel?null:buildStamps(b,'#202024',size*1.05);
    for(let i=0;i<=60;i++){const t=i/60;pushPath(22+t*256,36+Math.sin(t*Math.PI*2)*16,null)}
    SK.noRender=true;const origTaper=ST.taperForce;ST.taperForce=true;processStroke(true);ST.taperForce=origTaper;
    let out=c;
    if(b.style){const src=strokeSrc({x:0,y:0,w:300,h:72});out=newCanvas(300,72);const x=out.getContext('2d');if(b.style==='neon'){x.fillStyle='#202024';x.fillRect(0,0,300,72)}x.drawImage(src.img,src.sx,src.sy,300,72,0,0,300,72)}
    const url=out.toDataURL();previewCache[key]=url;return url;
  }finally{SK=saveSK;R.stroke=saveStroke;ST.sym=saveSym;SEL.on=saveSel;stampCache.key=''}
}
function allBrushes(){return[...BRUSHES,...(ST.custom||[])]}
function openBrushSheet(){
  const erase=ST.tool==='eraser';const cur=erase?ST.eraserBrushId:ST.brushId;
  const cat=ST.bcat||'all';
  let list=allBrushes().filter(b=>!(erase&&b.erase));
  if(cat==='fav')list=list.filter(b=>(ST.favs||[]).includes(b.id));else if(cat!=='all')list=list.filter(b=>b.cat===cat);
  const cb=getBrush(cur);
  openSheet(erase?'Bentuk Penghapus':`Kuas (${allBrushes().length})`,`
   <div class="chips hscroll">${BRUSH_CATS.map(([k,n])=>`<button class="chip ${k===cat?'on':''}" data-cat="${k}">${n}</button>`).join('')}</div>
   <div class="blist" style="margin-top:10px">${list.map(b=>`<div class="bitem ${b.id===cur?'on':''}" data-b="${b.id}"><img src="${brushPreview(getBrush(b.id))}" style="width:140px;height:34px;background:#f4f4f6;border-radius:6px;flex:none"><div style="flex:1;min-width:0">${esc(b.name)}</div><button class="ib star" data-fav="${b.id}" style="color:${(ST.favs||[]).includes(b.id)?'#fbbf24':'#666'}">★</button></div>`).join('')||'<div class="muted">Belum ada kuas di sini. Tandai bintang untuk favorit, atau simpan kuas kustom di bawah.</div>'}</div>
   <details style="margin-top:14px"><summary style="padding:8px 0;font-weight:600">Atur kuas: ${esc(cb.name)}</summary>
     ${BRUSH_SLIDERS.map(([k,n,mn,mx,st])=>`<div class="row"><label>${n}</label><input type="range" min="${mn}" max="${mx}" step="${st}" value="${cb[k]||0}" data-bs="${k}"><span class="val" data-bv="${k}">${(+(cb[k]||0)).toFixed(2)}</span></div>`).join('')}
     <div class="chips"><button class="chip" id="kReset">Reset kuas ini</button><button class="chip" id="kSave">Simpan sebagai kuas kustom</button>${cb.cat==='custom'?'<button class="chip" id="kDel">Hapus kuas kustom</button>':''}</div>
   </details>
   <div class="row" style="margin-top:10px"><label>Penstabil</label><input type="range" min="0" max="10" value="${ST.stab}" id="kStab"><span class="val" id="kStabV">${ST.stab}</span></div>
   <div class="toggles">
     <button class="chip ${ST.taperForce?'on':''}" id="kTaper">Paksa runcing (Force Taper)</button>
     <button class="chip ${ST.quick?'on':''}" id="kQuick">QuickShape (tahan jari)</button>
     <button class="chip ${ST.velSize?'on':''}" id="kVel">Ukuran ikut kecepatan</button>
   </div>
   <p class="muted">Tip: ketuk ikon kuas dua kali untuk membuka daftar ini. Tarik garis lalu tahan sebentar untuk membuat garis lurus, lingkaran, atau kotak.</p>`,sh=>{
     sh.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{ST.bcat=b.dataset.cat;saveST();openBrushSheet()});
     sh.querySelectorAll('[data-b]').forEach(b=>b.onclick=e=>{if(e.target.closest('[data-fav]'))return;if(erase)ST.eraserBrushId=b.dataset.b;else ST.brushId=b.dataset.b;saveST();refreshToolUI();closeSheet()});
     sh.querySelectorAll('[data-fav]').forEach(b=>b.onclick=()=>{const id=b.dataset.fav;ST.favs=ST.favs||[];const k=ST.favs.indexOf(id);if(k>=0)ST.favs.splice(k,1);else ST.favs.push(id);saveST();b.style.color=k>=0?'#666':'#fbbf24'});
     sh.querySelectorAll('[data-bs]').forEach(inp=>{inp.oninput=()=>{const k=inp.dataset.bs;ST.bOver=ST.bOver||{};ST.bOver[cur]={...(ST.bOver[cur]||{}),[k]:+inp.value};sh.querySelector(`[data-bv="${k}"]`).textContent=(+inp.value).toFixed(2);saveST()};inp.onchange=()=>{const im=sh.querySelector(`[data-b="${cur}"] img`);if(im)im.src=brushPreview(getBrush(cur))}});
     $('#kReset').onclick=()=>{if(ST.bOver)delete ST.bOver[cur];saveST();openBrushSheet()};
     $('#kSave').onclick=async()=>{const n=await promptBox('Nama kuas kustom',cb.name+' (kustom)');if(!n)return;const nb={...cb,id:'c_'+uid(),name:n.trim().slice(0,30),cat:'custom'};ST.custom=[...(ST.custom||[]),nb];ST.per[nb.id]={...perOf(cur)};if(erase)ST.eraserBrushId=nb.id;else ST.brushId=nb.id;ST.bcat='custom';saveST();refreshToolUI();openBrushSheet()};
     if($('#kDel'))$('#kDel').onclick=async()=>{if(!await confirmBox('Hapus kuas "'+cb.name+'"?','Hapus'))return;ST.custom=ST.custom.filter(c=>c.id!==cur);if(erase)ST.eraserBrushId='dip_hard';else ST.brushId='dip_hard';saveST();refreshToolUI();openBrushSheet()};
     $('#kStab').oninput=e=>{ST.stab=+e.target.value;$('#kStabV').textContent=ST.stab;saveST()};
     const tg=(id,k)=>{$(id).onclick=()=>{ST[k]=!ST[k];$(id).classList.toggle('on',ST[k]);saveST()}};
     tg('#kTaper','taperForce');tg('#kQuick','quick');tg('#kVel','velSize');
     const on=sh.querySelector('.bitem.on');if(on)on.scrollIntoView({block:'nearest'});
   },'brush');
}

/* color sheet */
function openColorSheet(){
  let [h,s,v]=rgbToHsv(...ST.color);let a=ST.alpha;
  openSheet('Warna',`
   <canvas id="svBox" width="320" height="170"></canvas>
   <canvas id="hueBar" class="bar" width="320" height="30"></canvas>
   <canvas id="aBar" class="bar" width="320" height="30"></canvas>
   <div class="row"><div class="sw" id="cNow" style="width:44px;height:44px"></div><input id="cHex" style="flex:1;font-family:monospace" maxlength="7"><span class="val" id="cA"></span></div>
   <div class="muted" style="margin:10px 0 6px">Terakhir dipakai</div><div class="swrow" id="cRecent"></div>
   <div class="muted" style="margin:12px 0 6px">Palet (tekan lama untuk menghapus)</div><div class="swrow" id="cPal"></div>
   <button class="chip" id="cPhoto" style="margin-top:10px">Ambil palet dari foto</button>`,sh=>{
     const sv=$('#svBox'),hb=$('#hueBar'),ab=$('#aBar');
     const fit=c=>{const r=c.getBoundingClientRect();c.width=Math.round(r.width*DPR);c.height=Math.round(r.height*DPR)};[sv,hb,ab].forEach(fit);
     const draw=()=>{
       const x=sv.getContext('2d'),W=sv.width,H=sv.height;const [hr,hg,hbb]=hsvToRgb(h,1,1);
       x.fillStyle=`rgb(${hr},${hg},${hbb})`;x.fillRect(0,0,W,H);
       let g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,'#fff');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
       g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,W,H);
       x.lineWidth=3*DPR;x.strokeStyle=v>.5?'#000':'#fff';x.beginPath();x.arc(s*W,(1-v)*H,8*DPR,0,7);x.stroke();
       const y=hb.getContext('2d');g=y.createLinearGradient(0,0,hb.width,0);for(let i=0;i<=6;i++){const [r1,g1,b1]=hsvToRgb(i*60%360,1,1);g.addColorStop(i/6,`rgb(${r1},${g1},${b1})`)}y.fillStyle=g;y.fillRect(0,0,hb.width,hb.height);
       y.strokeStyle='#fff';y.lineWidth=3*DPR;y.strokeRect(h/360*hb.width-4*DPR,1,8*DPR,hb.height-2);
       const z=ab.getContext('2d');z.clearRect(0,0,ab.width,ab.height);for(let i=0;i<ab.width;i+=10*DPR){z.fillStyle=((i/(10*DPR))|0)%2?'#ccc':'#fff';z.fillRect(i,0,10*DPR,ab.height/2);z.fillStyle=((i/(10*DPR))|0)%2?'#fff':'#ccc';z.fillRect(i,ab.height/2,10*DPR,ab.height/2)}
       const [r,gg,b]=hsvToRgb(h,s,v);g=z.createLinearGradient(0,0,ab.width,0);g.addColorStop(0,`rgba(${r|0},${gg|0},${b|0},0)`);g.addColorStop(1,`rgb(${r|0},${gg|0},${b|0})`);z.fillStyle=g;z.fillRect(0,0,ab.width,ab.height);
       z.strokeStyle='#000';z.lineWidth=3*DPR;z.strokeRect(a*ab.width-4*DPR,1,8*DPR,ab.height-2);
       const hex=rgbToHex(r,gg,b);$('#cNow').style.background=`rgba(${r|0},${gg|0},${b|0},${a})`;if(document.activeElement!==$('#cHex'))$('#cHex').value=hex.toUpperCase();$('#cA').textContent=Math.round(a*100)+'%';
     };
     const commit=()=>{ST.color=hsvToRgb(h,s,v).map(Math.round);ST.alpha=a;refreshToolUI();saveST()};
     const drag=(el,fn)=>{let on=false;const f=e=>{const r=el.getBoundingClientRect();fn(clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1));draw();commit()};el.onpointerdown=e=>{on=true;pcap(el,e.pointerId);f(e)};el.onpointermove=e=>{if(on)f(e)};el.onpointerup=el.onpointercancel=()=>on=false};
     drag(sv,(x,y)=>{s=x;v=1-y});drag(hb,x=>{h=x*359.9});drag(ab,x=>{a=Math.max(.01,x)});
     $('#cHex').oninput=e=>{const t=e.target.value.trim();if(/^#?[0-9a-f]{6}$/i.test(t)){[h,s,v]=rgbToHsv(...hexToRgb(t));draw();commit()}};
     const pick=hex=>{[h,s,v]=rgbToHsv(...hexToRgb(hex));a=1;draw();commit()};
     const renderSw=()=>{
       $('#cRecent').innerHTML=ST.recent.map(c=>`<button class="sw" style="background:${c}" data-c="${c}"></button>`).join('')||'<span class="muted">—</span>';
       $('#cPal').innerHTML=ST.palette.map((c,i)=>`<button class="sw" style="background:${c}" data-c="${c}" data-i="${i}"></button>`).join('')+`<button class="sw" id="cAdd" style="display:flex;align-items:center;justify-content:center"><svg><use href="#i-plus"/></svg></button>`;
       sh.querySelectorAll('#cRecent [data-c]').forEach(b=>b.onclick=()=>pick(b.dataset.c));
       sh.querySelectorAll('#cPal [data-c]').forEach(b=>{let t,long=false;b.onpointerdown=()=>{long=false;t=setTimeout(()=>{long=true;ST.palette.splice(+b.dataset.i,1);saveST();renderSw()},600)};b.onpointerup=b.onpointerleave=()=>clearTimeout(t);b.onclick=()=>{if(!long)pick(b.dataset.c)}});
       $('#cAdd').onclick=()=>{const hx=rgbToHex(...hsvToRgb(h,s,v));if(!ST.palette.includes(hx)){ST.palette.push(hx);saveST();renderSw()}};
     };
     renderSw();draw();$('#cPhoto').onclick=()=>$('#filePal').click();
   },'color');
}

/* layer sheet */
function openLayerSheet(){openSheet('Layer',`<div id="layerList"></div><div id="layerCtl"></div>`,()=>renderLayerPanel(),'layers')}
function updateLayerThumbs(){if(sheetOpen!=='layers')return;document.querySelectorAll('.lrow').forEach(r=>{const l=L.find(x=>x.id===r.dataset.id);const im=r.querySelector('.lt');if(l&&l.thumb&&im)im.src=l.thumb.toDataURL()})}
$('#fileImg').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importImageLayer(f)};

/* menu sheet */
let installEvt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;$('#gInstall').classList.remove('hidden')});
async function doInstall(){if(!installEvt){toast('Buka menu Chrome ⋮ lalu pilih "Tambahkan ke layar utama"',4000);return}installEvt.prompt();await installEvt.userChoice;installEvt=null;$('#gInstall').classList.add('hidden')}
$('#gInstall').onclick=doInstall;
function openMenuSheet(){
  openSheet('Menu',`
   <button class="menuitem" id="mPng"><svg><use href="#i-dl"/></svg>Simpan sebagai PNG</button>
   <button class="menuitem" id="mPngT"><svg><use href="#i-dl"/></svg>Simpan PNG transparan</button>
   <button class="menuitem" id="mProj"><svg><use href="#i-dl"/></svg>Backup proyek (.kanvas)</button>
   <button class="menuitem" id="mTl"><svg><use href="#i-film"/></svg>Video timelapse</button>
   <button class="menuitem" id="mPaper"><svg><use href="#i-paper"/></svg>Tekstur kertas</button>
   <button class="menuitem" id="mRef"><svg><use href="#i-img"/></svg>Gambar referensi melayang</button>
   <button class="menuitem" id="mRen"><svg><use href="#i-edit"/></svg>Ganti nama karya</button>
   <button class="menuitem" id="mInst"><svg><use href="#i-install"/></svg>Install aplikasi</button>
   <div class="muted" style="padding:8px 6px">Perkiraan memori: ±${memMB()} MB · ${L.length} layer · ${D.tlN||0} frame timelapse<br>Ketuk 2 jari = undo · ketuk 3 jari = redo · cubit = zoom</div>`,()=>{
     $('#mPng').onclick=()=>{closeSheet();exportPNG(false)};
     $('#mPngT').onclick=()=>{closeSheet();exportPNG(true)};
     $('#mProj').onclick=async()=>{closeSheet();await saveDoc(true);exportProject(await DB.get(D.id))};
     $('#mRen').onclick=async()=>{const n=await promptBox('Nama karya',D.name);if(n&&n.trim()){D.name=n.trim().slice(0,60);scheduleSave();toast('Nama diganti')}};
     $('#mInst').onclick=()=>{closeSheet();doInstall()};
     $('#mTl').onclick=()=>{closeSheet();exportTimelapse()};$('#mPaper').onclick=()=>openPaperSheet();$('#mRef').onclick=()=>{closeSheet();openReference()};
   },'menu');
}

/* ===================== modals ===================== */
function modal(html,onMount){const h=$('#modalHost');h.innerHTML=`<div class="modal"><div class="box">${html}</div></div>`;onMount(h.firstChild);return()=>{h.innerHTML=''}}
function confirmBox(msg,okText='OK'){return new Promise(res=>{const close=modal(`<h3>${esc(msg)}</h3><div class="acts"><button class="btn" id="mNo">Batal</button><button class="btn danger" id="mYes">${esc(okText)}</button></div>`,()=>{$('#mNo').onclick=()=>{close();res(false)};$('#mYes').onclick=()=>{close();res(true)}})})}
function promptBox(title,val){return new Promise(res=>{const close=modal(`<h3>${esc(title)}</h3><input id="mIn" style="width:100%" value="${esc(val||'')}"><div class="acts"><button class="btn" id="mNo">Batal</button><button class="btn pri" id="mYes">Simpan</button></div>`,()=>{const i=$('#mIn');i.focus();i.select();$('#mNo').onclick=()=>{close();res(null)};$('#mYes').onclick=()=>{close();res(i.value)};i.onkeydown=e=>{if(e.key==='Enter'){close();res(i.value)}}})})}
function newCanvasModal(){
  const presets=[['1:1 SD',1000,1000],['2000²',2000,2000],['3:4 Potret',1500,2000],['9:16 Story',1080,1920],['16:9 Full HD',1920,1080]];
  let bg='white';
  const close=modal(`<h3>Kanvas Baru</h3>
   <div class="chips" id="nPre">${presets.map((p,i)=>`<button class="chip" data-i="${i}">${p[0]}<br><span class="muted">${p[1]}×${p[2]}</span></button>`).join('')}</div>
   <div class="row" style="margin-top:12px"><input id="nW" type="number" min="16" max="2500" value="2000" style="width:100%"> × <input id="nH" type="number" min="16" max="2500" value="2000" style="width:100%"></div>
   <div class="muted">Maksimal 2500 px per sisi.</div>
   <div class="muted" style="margin:12px 0 6px">Latar</div>
   <div class="chips" id="nBg"><button class="chip on" data-bg="white">Putih</button><button class="chip" data-bg="transparent">Transparan</button><button class="chip" data-bg="dark">Gelap</button></div>
   <label class="row" style="margin-top:12px"><input type="checkbox" id="nAnim"> Mode animasi (frame, onion skin, audio)</label>
   <div class="acts"><button class="btn" id="nNo">Batal</button><button class="btn pri" id="nOk">Buat</button></div>`,()=>{
     document.querySelectorAll('#nPre [data-i]').forEach(b=>b.onclick=()=>{const p=presets[+b.dataset.i];$('#nW').value=p[1];$('#nH').value=p[2];document.querySelectorAll('#nPre .chip').forEach(c=>c.classList.toggle('on',c===b))});
     document.querySelectorAll('#nBg [data-bg]').forEach(b=>b.onclick=()=>{bg=b.dataset.bg;document.querySelectorAll('#nBg .chip').forEach(c=>c.classList.toggle('on',c===b))});
     $('#nNo').onclick=()=>close();
     $('#nOk').onclick=async()=>{const w=clamp(+$('#nW').value|0,16,2500),h=clamp(+$('#nH').value|0,16,2500);const an=$('#nAnim').checked;close();await createDoc(w,h,bg);if(an)animEnable()};
   });
}

/* ===================== gallery ===================== */
let thumbURLs=[];
async function renderGallery(){
  thumbURLs.forEach(u=>URL.revokeObjectURL(u));thumbURLs=[];
  let docs=[];try{docs=await DB.all()}catch(e){toast('Penyimpanan tidak tersedia')}
  docs.sort((a,b)=>b.updated-a.updated);
  const g=$('#grid');
  if(!docs.length){g.innerHTML=`<div class="empty">Belum ada karya.<br>Ketuk <b>Kanvas Baru</b> untuk mulai menggambar.</div>`;return}
  g.innerHTML=docs.map(d=>{let u='';if(d.thumb){u=URL.createObjectURL(d.thumb);thumbURLs.push(u)}return`<div class="card" data-id="${d.id}"><button class="th" data-open="${d.id}" style="background-image:url(${u})"></button><div class="meta"><div><div class="nm">${esc(d.name)}</div><div class="sz">${d.w}×${d.h} · ${d.layers.length} layer</div></div><button class="ib" data-more="${d.id}"><svg><use href="#i-dots"/></svg></button></div></div>`}).join('');
  g.querySelectorAll('[data-open]').forEach(b=>b.onclick=async()=>{const r=await DB.get(b.dataset.open);if(r)openDoc(r)});
  g.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>docMenu(b.dataset.more));
}
function docMenu(id){
  const close=modal(`<h3>Karya</h3>
   <button class="menuitem" id="dRen"><svg><use href="#i-edit"/></svg>Ganti nama</button>
   <button class="menuitem" id="dDup"><svg><use href="#i-copy"/></svg>Duplikat</button>
   <button class="menuitem" id="dExp"><svg><use href="#i-dl"/></svg>Backup proyek (.kanvas)</button>
   <button class="menuitem" id="dDel" style="color:#ff8a95"><svg><use href="#i-trash"/></svg>Hapus</button>
   <div class="acts"><button class="btn" id="dX">Tutup</button></div>`,()=>{
     $('#dX').onclick=()=>close();
     $('#dRen').onclick=async()=>{close();const r=await DB.get(id);const n=await promptBox('Nama karya',r.name);if(n&&n.trim()){r.name=n.trim().slice(0,60);await DB.put(r);renderGallery()}};
     $('#dDup').onclick=async()=>{close();const r=await DB.get(id);r.id=uid();r.name+=' (salinan)';r.updated=Date.now();r.tlN=0;const cp=async l=>{if(l.blobKey){const b=await DB.bget(l.blobKey);l.blobKey=uid();await DB.bput(l.blobKey,b)}};for(const l of r.layers)await cp(l);if(r.anim){for(const f of r.anim.frames)for(const l of f.layers||[])await cp(l);if(r.anim.audio)await cp(r.anim.audio)}await DB.put(r);renderGallery()};
     $('#dExp').onclick=async()=>{close();exportProject(await DB.get(id))};
     $('#dDel').onclick=async()=>{close();const r=await DB.get(id);if(await confirmBox('Hapus "'+r.name+'"? Tidak bisa dibatalkan.','Hapus')){await deleteDocAll(r);renderGallery()}};
   });
}
$('#fabNew').onclick=newCanvasModal;
$('#gImport').onclick=()=>$('#fileProj').click();
$('#fileProj').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importProject(f)};

/* ===================== boot ===================== */
(async function boot(){
  try{await DB.open();const s=await DB.kget('settings');if(s)Object.assign(ST,s);ST.tool=ST.tool==='picker'?'brush':ST.tool}catch(e){console.error(e)}
  window._placeUR();refreshToolUI();renderGallery();
  if('serviceWorker' in navigator&&location.protocol==='https:'){
    const had=!!navigator.serviceWorker.controller;let reloaded=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||reloaded)return;if(D){toast('Versi baru tersedia. Tutup lalu buka lagi aplikasinya untuk memperbarui.',4000);return}reloaded=true;location.reload()});
    navigator.serviceWorker.register('./sw.js').then(r=>r.update()).catch(()=>{})}
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
})();
