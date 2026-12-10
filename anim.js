'use strict';
/* ===================== Mode animasi ===================== */
let AN=null; // {fps, frames:[{id,layers,activeId,flat}], cur, onion:{on,n,op}, audio:{key,name,blob}}
let anPlay=null;
const anFlatScale=()=>Math.min(1,900/Math.max(D.w,D.h));
function animSaveState(){
  if(!AN)return null;
  return{fps:AN.fps,cur:AN.cur,onion:AN.onion,loops:AN.loops||1,audio:AN.audio?{key:AN.audio.key,name:AN.audio.name}:null,
    frames:AN.frames.map((f,i)=>({id:f.id,activeId:i===AN.cur?act().id:f.activeId,layers:i===AN.cur?null:f.layers.map(l=>({...metaOf(l),strokes:l.strokes||null,blobKey:l.blobKey,bx:l.bx||0,by:l.by||0}))}))};
}
async function animPersist(keys){ // simpan blob layer frame lain + audio, kumpulkan kunci
  if(!AN)return;
  for(let i=0;i<AN.frames.length;i++){if(i===AN.cur)continue;for(const l of AN.frames[i].layers){if(l.blob&&!l.blobKey){const k=uid();await DB.bput(k,l.blob);l.blobKey=k}if(l.blobKey)keys.add(l.blobKey)}}
  if(AN.audio){if(AN.audio.blob&&!AN.audio.key){AN.audio.key=uid();await DB.bput(AN.audio.key,AN.audio.blob)}if(AN.audio.key)keys.add(AN.audio.key)}
}
async function animLoad(rec){
  AN=null;const a=rec.anim;if(!a)return;
  AN={fps:a.fps||8,cur:a.cur||0,onion:a.onion||{on:true,n:1,op:.3},loops:a.loops||1,audio:a.audio?{...a.audio,blob:a.audio.key?await DB.bget(a.audio.key):null}:null,frames:[]};
  for(let i=0;i<a.frames.length;i++){const f=a.frames[i];let layers=null;
    if(i!==AN.cur){layers=[];for(const m of f.layers||[])layers.push({...m,blob:m.blobKey?await DB.bget(m.blobKey)||null:null,thumb:null,canvas:null})}
    AN.frames.push({id:f.id,activeId:f.activeId,layers,flat:null})}
  AN.cur=clamp(AN.cur,0,AN.frames.length-1);
}
function animKeysOfRec(rec){const k=[];if(rec.anim){for(const f of rec.anim.frames||[])for(const l of f.layers||[])if(l.blobKey)k.push(l.blobKey);if(rec.anim.audio&&rec.anim.audio.key)k.push(rec.anim.audio.key)}return k}
async function animEnable(){
  if(AN)return;
  if(Math.max(D.w,D.h)>1500)toast('Tips: untuk animasi, kanvas 1080 px lebih ringan di HP',3500);
  AN={fps:8,cur:0,onion:{on:true,n:1,op:.3},loops:1,audio:null,frames:[{id:uid(),layers:null,activeId:act().id,flat:null}]};
  U=[];RD=[];updateURButtons();animUI();scheduleSave();
}
async function animDisable(){
  if(!AN)return;if(AN.frames.length>1&&!await confirmBox('Matikan mode animasi? Hanya frame yang sedang dibuka yang disimpan.','Matikan'))return;
  animStop();AN=null;animUI();scheduleSave();requestRender();
}
async function snapLayers(){await flushActive();return L.map(l=>({...metaOf(l),strokes:l.strokes||null,blob:l.blob,blobKey:l.blobKey,bx:l.bx||0,by:l.by||0,thumb:copyThumb(l.thumb),canvas:null}))}
async function animGo(i,opts={}){
  if(!AN||i===AN.cur||i<0||i>=AN.frames.length||busyN)return;
  if(TF)commitTransform();
  setBusy(true,'Pindah frame…');
  try{
    const cf=AN.frames[AN.cur];cf.layers=await snapLayers();cf.activeId=act().id;
    cf.flat=await flatBlob();cf.flatBmp=null;
    L.forEach(l=>{if(l.canvas)freeCanvas(l.canvas)});
    AN.cur=i;const nf=AN.frames[i];
    L=nf.layers.map(l=>({...l,canvas:null}));nf.layers=null;
    A=Math.max(0,L.findIndex(l=>l.id===nf.activeId));activeDirty=false;U=[];RD=[];
    await rebuildAll();updateURButtons();
  }finally{setBusy(false)}
  anOnionCache={};animUI();requestRender();scheduleSave();
}
async function curFlatCanvas(){await compositeRange(0,L.length-1,R.tmp,false);const s=anFlatScale();const c=newCanvas(D.w*s,D.h*s);c.getContext('2d').drawImage(R.tmp,0,0,c.width,c.height);R.tmp.getContext('2d').clearRect(0,0,D.w,D.h);return c}
async function flatBlob(){const c=await curFlatCanvas();const b=await toBlob(c,'image/webp',.85);freeCanvas(c);return b}
async function frameFlat(i){ // ImageBitmap kecil untuk frame i
  const f=AN.frames[i];if(i===AN.cur){const c=await curFlatCanvas();const b=await createImageBitmap(c);freeCanvas(c);return b}
  if(f.flatBmp)return f.flatBmp;
  if(!f.flat){ // gabungkan layer frame (tanpa memuat ke editor)
    const saveL=L;try{L=f.layers;const t=newCanvas(D.w,D.h);await compositeRange(0,L.length-1,t,false);const s=anFlatScale();const c=newCanvas(D.w*s,D.h*s);c.getContext('2d').drawImage(t,0,0,c.width,c.height);freeCanvas(t);f.flat=await toBlob(c,'image/webp',.85);freeCanvas(c)}finally{L=saveL}
  }
  f.flatBmp=await createImageBitmap(f.flat);return f.flatBmp;
}
async function animAdd(dup){
  if(!AN)return;if(TF)commitTransform();
  setBusy(true,'Membuat frame…');
  let layers;
  try{
    if(dup){layers=(await snapLayers()).map(l=>({...l,id:uid()}))}else{const l=mkLayer('Layer 1');layers=[l]}
  }finally{setBusy(false)}
  const nf={id:uid(),layers,activeId:layers[layers.length-1].id,flat:null};
  AN.frames.splice(AN.cur+1,0,nf);
  const tgt=AN.cur+1;AN.cur=AN.cur; // pindah ke frame baru
  const cur=AN.cur;AN.cur=cur;await animGo(tgt);
}
async function animDel(){
  if(!AN||AN.frames.length<2){toast('Minimal ada satu frame');return}
  if(!await confirmBox('Hapus frame '+(AN.cur+1)+'?','Hapus'))return;
  const del=AN.cur;const to=del>0?del-1:1;
  await animGo(to);const idx=AN.frames.findIndex((f,i)=>i===del);AN.frames.splice(del,1);if(AN.cur>del)AN.cur--;
  anOnionCache={};animUI();requestRender();scheduleSave();
}
function animMove(d){if(!AN)return;const j=AN.cur+d;if(j<0||j>=AN.frames.length)return;[AN.frames[AN.cur],AN.frames[j]]=[AN.frames[j],AN.frames[AN.cur]];AN.cur=j;anOnionCache={};animUI();requestRender();scheduleSave()}
/* ---------- onion skin ---------- */
let anOnionCache={};
async function onionFor(i,tint){
  const key=i+tint;if(anOnionCache[key])return anOnionCache[key];
  anOnionCache[key]='loading';
  const b=await frameFlat(i);const c=newCanvas(b.width,b.height),x=c.getContext('2d');x.drawImage(b,0,0);x.globalCompositeOperation='source-atop';x.fillStyle=tint;x.globalAlpha=.85;x.fillRect(0,0,c.width,c.height);
  anOnionCache[key]=c;requestRender();return c;
}
function renderOnion(c){
  if(!AN||!AN.onion.on||anPlay)return;
  const n=AN.onion.n||1;
  for(let k=1;k<=n;k++){
    for(const [i,tint] of[[AN.cur-k,'#ff3355'],[AN.cur+k,'#22aa66']]){
      if(i<0||i>=AN.frames.length)continue;const o=anOnionCache[i+tint];
      if(!o){onionFor(i,tint);continue}if(o==='loading')continue;
      c.save();c.globalAlpha=AN.onion.op/k;c.drawImage(o,0,0,D.w,D.h);c.restore();
    }
  }
}
/* ---------- putar ---------- */
async function animPlay(){
  if(!AN||anPlay)return;if(TF)commitTransform();
  setBusy(true,'Menyiapkan…');let bmps=[];
  try{for(let i=0;i<AN.frames.length;i++)bmps.push(await frameFlat(i))}finally{setBusy(false)}
  const ov=document.createElement('div');ov.id='anPlay';ov.innerHTML='<canvas></canvas><div class="muted" style="position:absolute;bottom:20px;left:0;right:0;text-align:center">Ketuk untuk berhenti</div>';document.body.appendChild(ov);
  const cv=ov.querySelector('canvas');cv.width=innerWidth*DPR;cv.height=innerHeight*DPR;const x=cv.getContext('2d');
  let audio=null;if(AN.audio&&AN.audio.blob){audio=new Audio(URL.createObjectURL(AN.audio.blob));audio.play().catch(()=>{})}
  const t0=performance.now();let raf=0;
  const s=Math.min(cv.width/D.w,cv.height/D.h)*.95;const w=D.w*s,h=D.h*s;
  const step=()=>{const i=Math.floor((performance.now()-t0)/1000*AN.fps)%bmps.length;x.fillStyle='#000';x.fillRect(0,0,cv.width,cv.height);x.fillStyle=D.bg==='dark'?'#1b1b1f':'#fff';x.fillRect((cv.width-w)/2,(cv.height-h)/2,w,h);x.drawImage(bmps[i],(cv.width-w)/2,(cv.height-h)/2,w,h);raf=requestAnimationFrame(step)};
  step();
  anPlay={stop:()=>{cancelAnimationFrame(raf);if(audio){audio.pause();URL.revokeObjectURL(audio.src)}ov.remove();anPlay=null;requestRender()}};
  ov.onclick=()=>animStop();
}
function animStop(){if(anPlay)anPlay.stop()}
/* ---------- ekspor ---------- */
async function animExportWebm(){
  if(!AN)return;if(typeof MediaRecorder==='undefined'){toast('Browser ini belum mendukung ekspor video');return}
  setBusy(true,'Membuat video…');
  try{
    const bmps=[];for(let i=0;i<AN.frames.length;i++)bmps.push(await frameFlat(i));
    const s=Math.min(1,1080/Math.max(D.w,D.h));const W=Math.round(D.w*s/2)*2,H=Math.round(D.h*s/2)*2;
    const cv=newCanvas(W,H),x=cv.getContext('2d');const stream=cv.captureStream(AN.fps);
    let actx=null,src=null;const loops=AN.loops||1;let dur=bmps.length/AN.fps*loops;
    if(AN.audio&&AN.audio.blob){try{actx=new AudioContext();const buf=await actx.decodeAudioData(await AN.audio.blob.arrayBuffer());const dest=actx.createMediaStreamDestination();src=actx.createBufferSource();src.buffer=buf;src.connect(dest);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}catch(e){console.warn(e)}}
    const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';
    const rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:4e6}:{});const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    const done=new Promise(r=>rec.onstop=r);
    const draw=i=>{x.fillStyle=D.bg==='dark'?'#1b1b1f':'#ffffff';x.fillRect(0,0,W,H);x.drawImage(bmps[i%bmps.length],0,0,W,H)};
    draw(0);rec.start(200);if(src)src.start();
    const t0=performance.now();
    await new Promise(res=>{const tick=()=>{const el=(performance.now()-t0)/1000;if(el>=dur){res();return}draw(Math.floor(el*AN.fps));setTimeout(tick,1000/AN.fps/2)};tick()});
    rec.stop();await done;if(src)try{src.stop()}catch(e){};if(actx)actx.close();
    download(new Blob(chunks,{type:'video/webm'}),safeName(D.name)+'.webm');freeCanvas(cv);
  }catch(e){console.error(e);toast('Gagal membuat video: '+e.message)}
  finally{setBusy(false)}
}
async function animExportGif(){
  if(!AN)return;setBusy(true,'Membuat GIF…');await raf();
  try{
    const s=Math.min(1,480/Math.max(D.w,D.h));const W=Math.max(1,Math.round(D.w*s)),H=Math.max(1,Math.round(D.h*s));
    const cv=newCanvas(W,H),x=cv.getContext('2d',{willReadFrequently:true});const frames=[];
    for(let i=0;i<AN.frames.length;i++){const b=await frameFlat(i);x.fillStyle=D.bg==='dark'?'#1b1b1f':'#ffffff';x.fillRect(0,0,W,H);x.drawImage(b,0,0,W,H);frames.push(x.getImageData(0,0,W,H).data)}
    const gif=encodeGif(W,H,frames,Math.round(100/AN.fps));download(new Blob([gif],{type:'image/gif'}),safeName(D.name)+'.gif');freeCanvas(cv);
  }catch(e){console.error(e);toast('Gagal membuat GIF: '+e.message)}
  finally{setBusy(false)}
}
function encodeGif(W,H,frames,delay){ // palet 6x7x6 + dithering
  const out=[];const b=v=>out.push(v&255),w16=v=>{b(v);b(v>>8)};const str=s=>{for(const c of s)b(c.charCodeAt(0))};
  const pal=[];for(let r=0;r<6;r++)for(let g=0;g<7;g++)for(let bl=0;bl<6;bl++)pal.push([r*51,Math.round(g*42.5),bl*51]);while(pal.length<256)pal.push([0,0,0]);
  str('GIF89a');w16(W);w16(H);b(0xF7);b(0);b(0);for(const c of pal){b(c[0]);b(c[1]);b(c[2])}
  str('!');b(0xFF);b(11);str('NETSCAPE2.0');b(3);b(1);w16(0);b(0);
  const bay=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  for(const d of frames){
    b(0x21);b(0xF9);b(4);b(0);w16(Math.max(2,delay));b(0);b(0);
    b(0x2C);w16(0);w16(0);w16(W);w16(H);b(0);
    const idx=new Uint8Array(W*H);
    for(let y=0;y<H;y++)for(let x0=0;x0<W;x0++){const i=(y*W+x0)*4;const t=(bay[(y&3)*4+(x0&3)]/16-.5);const r=clamp(Math.round(d[i]/51+t),0,5),g=clamp(Math.round(d[i+1]/42.5+t),0,6),bb=clamp(Math.round(d[i+2]/51+t),0,5);idx[y*W+x0]=r*42+g*6+bb}
    lzw(idx,8,out);
  }
  b(0x3B);return new Uint8Array(out);
}
function lzw(px,minCode,out){
  out.push(minCode);const clear=1<<minCode,eoi=clear+1;let size=minCode+1,next=eoi+1;let dict=new Map();
  let buf=0,bits=0;const block=[];const emit=c=>{buf|=c<<bits;bits+=size;while(bits>=8){block.push(buf&255);buf>>=8;bits-=8;if(block.length===255){out.push(255,...block);block.length=0}}};
  emit(clear);let cur=px[0];
  for(let i=1;i<px.length;i++){const k=px[i];const key=cur*4096+k;const v=dict.get(key);if(v!==undefined){cur=v;continue}emit(cur);if(next<4096){dict.set(key,next++);if(next>(1<<size)&&size<12)size++}else{emit(clear);dict=new Map();size=minCode+1;next=eoi+1}cur=k}
  emit(cur);emit(eoi);if(bits>0)block.push(buf&255);if(block.length)out.push(block.length,...block);out.push(0);
}
/* ---------- UI timeline ---------- */
let anThumbURLs=[];
async function animUI(){
  const bar=$('#anBar');$('#bAnim').classList.toggle('on',!!AN);document.body.classList.toggle('animon',!!AN);
  if(!AN){bar.classList.add('hidden');return}
  bar.classList.remove('hidden');
  anThumbURLs.forEach(u=>URL.revokeObjectURL(u));anThumbURLs=[];
  bar.innerHTML=`<div class="anrow"><button class="ib" id="anPlayB" title="Putar"><svg><use href="#i-play"/></svg></button>
   <div class="anframes" id="anFr">${AN.frames.map((f,i)=>`<button class="anf ${i===AN.cur?'on':''}" data-af="${i}"><span>${i+1}</span></button>`).join('')}</div>
   <button class="ib" id="anAdd" title="Tambah frame"><svg><use href="#i-plus"/></svg></button><button class="ib" id="anMore" title="Atur animasi"><svg><use href="#i-dots"/></svg></button></div>`;
  bar.querySelectorAll('[data-af]').forEach(b=>b.onclick=()=>animGo(+b.dataset.af));
  $('#anPlayB').onclick=animPlay;$('#anAdd').onclick=()=>animAdd(false);$('#anMore').onclick=openAnimSheet;
  const on=bar.querySelector('.anf.on');if(on)on.scrollIntoView({inline:'center',block:'nearest'});
  for(let i=0;i<AN.frames.length;i++){const el=bar.querySelector(`[data-af="${i}"]`);if(!el)continue;
    const f=AN.frames[i];let blob=f.flat;
    if(i===AN.cur){const c=compositeSmall(80/Math.max(D.w,D.h),true);el.style.backgroundImage=`url(${c.toDataURL()})`;freeCanvas(c);continue}
    if(!blob){try{await frameFlat(i);blob=f.flat}catch(e){}}
    if(blob){const u=URL.createObjectURL(blob);anThumbURLs.push(u);el.style.backgroundImage=`url(${u})`}}
}
function openAnimSheet(){
  if(!AN){openSheet('Animasi',`<p>Mode animasi membuat gambar bergerak frame demi frame, dengan onion skin dan trek audio.</p><button class="btn pri" id="anOn">Aktifkan mode animasi</button>`,()=>{$('#anOn').onclick=()=>{closeSheet();animEnable()}},'anim');return}
  openSheet('Animasi',`
   <div class="row"><label>Kecepatan</label><input type="range" min="1" max="24" value="${AN.fps}" id="anFps"><span class="val" id="anFpsV">${AN.fps} fps</span></div>
   <div class="toggles"><button class="chip ${AN.onion.on?'on':''}" id="anOn2">Onion skin</button></div>
   <div class="row"><label>Frame onion</label><input type="range" min="1" max="3" value="${AN.onion.n}" id="anOn3"><span class="val" id="anOn3V">${AN.onion.n}</span></div>
   <div class="row"><label>Opasitas onion</label><input type="range" min="5" max="80" value="${Math.round(AN.onion.op*100)}" id="anOp"></div>
   <div class="chips" style="margin:10px 0"><button class="chip" id="anDup">Duplikat frame</button><button class="chip" id="anL">← Geser</button><button class="chip" id="anR">Geser →</button><button class="chip" id="anDel">Hapus frame</button></div>
   <div class="muted" style="margin:8px 0 4px">Trek audio: ${AN.audio?esc(AN.audio.name):'belum ada'}</div>
   <div class="chips"><button class="chip" id="anAud">${AN.audio?'Ganti audio':'Unggah audio (MP3/WAV)'}</button>${AN.audio?'<button class="chip" id="anAudX">Hapus audio</button>':''}</div>
   <div class="row" style="margin-top:10px"><label>Ulangi (video)</label><input type="range" min="1" max="10" value="${AN.loops||1}" id="anLp"><span class="val" id="anLpV">${AN.loops||1}×</span></div>
   <div class="chips" style="margin-top:6px"><button class="chip on" id="anWebm">Ekspor video WebM</button><button class="chip" id="anGif">Ekspor GIF</button></div>
   <div style="margin-top:14px"><button class="btn danger" id="anOff">Matikan mode animasi</button></div>
   <p class="muted">${AN.frames.length} frame · durasi ${(AN.frames.length/AN.fps).toFixed(1)} detik</p>`,()=>{
    $('#anFps').oninput=e=>{AN.fps=+e.target.value;$('#anFpsV').textContent=AN.fps+' fps';scheduleSave()};
    $('#anOn2').onclick=()=>{AN.onion.on=!AN.onion.on;$('#anOn2').classList.toggle('on',AN.onion.on);requestRender();scheduleSave()};
    $('#anOn3').oninput=e=>{AN.onion.n=+e.target.value;$('#anOn3V').textContent=AN.onion.n;requestRender()};
    $('#anOp').oninput=e=>{AN.onion.op=e.target.value/100;requestRender()};
    $('#anLp').oninput=e=>{AN.loops=+e.target.value;$('#anLpV').textContent=AN.loops+'×'};
    $('#anDup').onclick=()=>{closeSheet();animAdd(true)};$('#anL').onclick=()=>animMove(-1);$('#anR').onclick=()=>animMove(1);$('#anDel').onclick=()=>{closeSheet();animDel()};
    $('#anAud').onclick=()=>$('#fileAud').click();
    if($('#anAudX'))$('#anAudX').onclick=()=>{AN.audio=null;scheduleSave();openAnimSheet()};
    $('#anWebm').onclick=()=>{closeSheet();animExportWebm()};$('#anGif').onclick=()=>{closeSheet();animExportGif()};
    $('#anOff').onclick=()=>{closeSheet();animDisable()};
  },'anim');
}
addEventListener('DOMContentLoaded',()=>{
$('#fileAud').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f||!AN)return;if(f.size>25e6){toast('File audio terlalu besar (maks 25 MB)');return}AN.audio={name:f.name,blob:f,key:null};scheduleSave();toast('Audio ditambahkan');if(sheetOpen==='anim')openAnimSheet()};
$('#bAnim').onclick=()=>openAnimSheet();
});
