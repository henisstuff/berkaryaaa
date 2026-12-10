'use strict';
/* ===================== Timelapse, komik, referensi, palet foto, tekstur kertas ===================== */
function tlGetAll(id){return DB.tx('tl','readonly',s=>s.getAll(IDBKeyRange.bound(id+':',id+':￿')))}
async function exportTimelapse(){
  if(!D)return;await saveDoc(true);
  const blobs=await tlGetAll(D.id);
  if(!blobs||blobs.length<3){toast('Rekaman timelapse belum cukup. Terus menggambar, frame direkam setiap 8 goresan.',3500);return}
  const dur=await chooseBox(`Video timelapse (${blobs.length} frame terekam)`,[['15','15 detik'],['30','30 detik'],['60','60 detik']]);if(!dur)return;
  if(typeof MediaRecorder==='undefined'){toast('Browser ini belum mendukung ekspor video');return}
  setBusy(true,'Membuat timelapse…');
  try{
    const secs=+dur;const maxF=secs*24;const step=Math.max(1,blobs.length/maxF);const pick=[];for(let i=0;i<blobs.length;i+=step)pick.push(blobs[Math.floor(i)]);
    const fps=Math.min(24,Math.max(2,pick.length/secs));
    const s=Math.min(1,1080/Math.max(D.w,D.h));const W=Math.round(D.w*s/2)*2,H=Math.round(D.h*s/2)*2;
    const cv=newCanvas(W,H),x=cv.getContext('2d');
    const fin=newCanvas(W,H);await compositeRange(0,L.length-1,R.tmp,true);fin.getContext('2d').drawImage(R.tmp,0,0,W,H);
    const stream=cv.captureStream(30);const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';
    const rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:4e6}:{});const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const done=new Promise(r=>rec.onstop=r);
    x.fillStyle='#fff';x.fillRect(0,0,W,H);rec.start(250);
    for(let i=0;i<pick.length;i++){const b=await createImageBitmap(pick[i]);x.drawImage(b,0,0,W,H);b.close();$('#busy').textContent=`Membuat timelapse… ${Math.round(i/pick.length*100)}%`;await sleep(1000/fps)}
    x.drawImage(fin,0,0);await sleep(2000);
    rec.stop();await done;freeCanvas(cv);freeCanvas(fin);
    download(new Blob(chunks,{type:'video/webm'}),safeName(D.name)+'-timelapse.webm');
  }catch(e){console.error(e);toast('Gagal: '+e.message)}
  finally{setBusy(false)}
}
/* ---------- panel komik ---------- */
const PANEL_LAYOUTS={'1 panel':[[0,0,1,1]],'2 atas-bawah':[[0,0,1,.5],[0,.5,1,1]],'2 kiri-kanan':[[0,0,.5,1],[.5,0,1,1]],'3 baris':[[0,0,1,1/3],[0,1/3,1,2/3],[0,2/3,1,1]],'4 kotak':[[0,0,.5,.5],[.5,0,1,.5],[0,.5,.5,1],[.5,.5,1,1]],'5 (2+3)':[[0,0,.5,.45],[.5,0,1,.45],[0,.45,1/3,1],[1/3,.45,2/3,1],[2/3,.45,1,1]],'6 kotak':[[0,0,.5,1/3],[.5,0,1,1/3],[0,1/3,.5,2/3],[.5,1/3,1,2/3],[0,2/3,.5,1],[.5,2/3,1,1]],'Manga dinamis':[[0,0,1,.3],[0,.3,.6,.62],[.6,.3,1,.62],[0,.62,.35,1],[.35,.62,1,1]]};
function openPanelSheet(){
  const P=ST.panel||(ST.panel={lay:'4 kotak',gut:3,line:.6,mar:5});
  openSheet('Panel Komik',`<div class="chips">${Object.keys(PANEL_LAYOUTS).map(k=>`<button class="chip ${P.lay===k?'on':''}" data-pl="${esc(k)}">${k}</button>`).join('')}</div>
   <div class="row"><label>Jarak antar panel</label><input type="range" min="0" max="10" step=".5" value="${P.gut}" id="pG"><span class="val" id="pGv">${P.gut}%</span></div>
   <div class="row"><label>Tebal garis</label><input type="range" min=".1" max="2" step=".1" value="${P.line}" id="pL"><span class="val" id="pLv">${P.line}%</span></div>
   <div class="row"><label>Margin</label><input type="range" min="0" max="12" step=".5" value="${P.mar}" id="pM"><span class="val" id="pMv">${P.mar}%</span></div>
   <p class="muted">Panel dibuat di layer baru: area di luar panel jadi putih, isi panel tetap transparan sehingga gambar di bawahnya terlihat.</p>
   <button class="btn pri" id="pOk">Buat panel</button>`,sh=>{
    sh.querySelectorAll('[data-pl]').forEach(b=>b.onclick=()=>{P.lay=b.dataset.pl;saveST();openPanelSheet()});
    for(const [id,k] of[['pG','gut'],['pL','line'],['pM','mar']]){$('#'+id).oninput=e=>{P[k]=+e.target.value;$('#'+id+'v').textContent=P[k]+'%';saveST()}}
    $('#pOk').onclick=async()=>{closeSheet();await structOp(async()=>{const c=newCanvas(D.w,D.h),x=c.getContext('2d');const u=Math.min(D.w,D.h)/100;const m=P.mar*u,g=P.gut*u/2,lw=Math.max(1,P.line*u);
      x.fillStyle='#fff';x.fillRect(0,0,D.w,D.h);const W=D.w-m*2,H=D.h-m*2;const rects=PANEL_LAYOUTS[P.lay].map(([a,b,cc,d])=>[m+a*W+(a>0?g:0),m+b*H+(b>0?g:0),m+cc*W-(cc<1?g:0),m+d*H-(d<1?g:0)]);
      for(const [x0,y0,x1,y1] of rects)x.clearRect(x0,y0,x1-x0,y1-y0);x.strokeStyle='#000';x.lineWidth=lw;for(const [x0,y0,x1,y1] of rects)x.strokeRect(x0+lw/2,y0+lw/2,x1-x0-lw,y1-y0-lw);
      const l=mkLayer('Panel komik');l.folder=folderOfNew();await encodeLayer(l,c);makeThumb(l,c);freeCanvas(c);L.push(l);A=L.length-1})};
  },'panel');
}
/* ---------- balon dialog ---------- */
let BL=null;
function balloonPath(x,b,kind,tail){
  const x0=Math.min(b.x0,b.x1),y0=Math.min(b.y0,b.y1),x1=Math.max(b.x0,b.x1),y1=Math.max(b.y0,b.y1);const w=x1-x0,h=y1-y0,cx=(x0+x1)/2,cy=(y0+y1)/2,rx=w/2,ry=h/2;
  const parts=[];
  const body=new Path2D();
  if(kind==='oval')body.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);
  else if(kind==='kotak'){const r=Math.min(w,h)*.18;body.roundRect?body.roundRect(x0,y0,w,h,r):body.rect(x0,y0,w,h)}
  else if(kind==='awan'){const n=11;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,bx=cx+Math.cos(a)*rx*.82,by=cy+Math.sin(a)*ry*.8;const br=Math.min(rx,ry)*.38;body.moveTo(bx+br,by);body.arc(bx,by,br,0,Math.PI*2)}body.moveTo(cx+rx*.8,cy);body.ellipse(cx,cy,rx*.82,ry*.8,0,0,Math.PI*2)}
  else{const n=18;for(let i=0;i<=n*2;i++){const a=i/(n*2)*Math.PI*2;const k=i%2?1:.72+((i*37)%7)/30;const px=cx+Math.cos(a)*rx*k,py=cy+Math.sin(a)*ry*k;i?body.lineTo(px,py):body.moveTo(px,py)}body.closePath()}
  parts.push(body);
  if(tail!=='none'){const sgn=tail==='kanan'?1:-1;const tp=new Path2D();
    if(kind==='awan'){const r0=Math.min(rx,ry)*.16;tp.arc(cx+sgn*rx*.55,y1+ry*.25,r0,0,Math.PI*2);tp.moveTo(cx+sgn*rx*.8+r0*.6,y1+ry*.55);tp.arc(cx+sgn*rx*.8,y1+ry*.55,r0*.6,0,Math.PI*2)}
    else{tp.moveTo(cx+sgn*rx*.1,cy+ry*.6);tp.lineTo(cx+sgn*rx*.85,y1+ry*.7);tp.lineTo(cx+sgn*rx*.45,cy+ry*.5);tp.closePath()}
    parts.push(tp)}
  return parts;
}
function drawBalloon(x,b,lw){
  const ps=balloonPath(x,b,ST.balloon.kind,ST.balloon.tail);
  x.save();x.lineJoin='round';x.strokeStyle='#000';x.lineWidth=lw*2;for(const p of ps)x.stroke(p);x.fillStyle='#fff';for(const p of ps)x.fill(p);x.restore();
}
const BALLOON_TOOL={down:p=>{BL={x0:p.x,y0:p.y,x1:p.x,y1:p.y};requestRender()},move:p=>{if(!BL)return;BL.x1=p.x;BL.y1=p.y;requestRender()},
  up:async c=>{const b=BL;BL=null;requestRender();if(c||!b||Math.abs(b.x1-b.x0)<10||Math.abs(b.y1-b.y0)<10)return;
    await structOp(async()=>{const cv=newCanvas(D.w,D.h);drawBalloon(cv.getContext('2d'),b,Math.max(2,Math.min(D.w,D.h)/250*ST.balloon.line));const l=mkLayer('Balon');l.folder=folderOfNew();await encodeLayer(l,cv);makeThumb(l,cv);freeCanvas(cv);L.splice(A+1,0,l);A=A+1})},
  cancel:()=>{BL=null;requestRender()}};
/* ---------- teks ---------- */
const FONTS=[['Sans','system-ui, Roboto, "Segoe UI", sans-serif'],['Serif','Georgia, "Noto Serif", "Times New Roman", serif'],['Bulat','"Arial Rounded MT Bold", "Varela Round", "Nunito", system-ui, sans-serif'],['Komik','"Comic Sans MS", "Comic Neue", "Chalkboard SE", cursive'],['Tulisan tangan','"Segoe Print", "Bradley Hand", "Dancing Script", cursive'],['Mono','ui-monospace, "Roboto Mono", monospace'],['Tebal','Impact, "Anton", "Arial Black", sans-serif']];
const TEXT_TOOL={down:()=>{},move:()=>{},cancel:()=>{},up:async c=>{if(c)return;const p=TEXT_TOOL._p;if(p)textDialog(p)}};
function textDialog(p){
  const T=ST.text||(ST.text={font:0,size:6,bold:false,outline:true,ow:12,vert:false});
  const close=modal(`<h3>Teks</h3><textarea id="txT" rows="3" style="width:100%;font:16px system-ui;background:#24242a;color:#eee;border:1px solid #33333b;border-radius:8px;padding:8px" placeholder="Tulis teks…"></textarea>
   <div class="row"><label>Font</label><select id="txF" style="flex:1">${FONTS.map((f,i)=>`<option value="${i}" ${T.font==i?'selected':''} style="font-family:${f[1]}">${f[0]}</option>`).join('')}</select></div>
   <div class="row"><label>Ukuran</label><input type="range" min="1" max="30" step=".5" value="${T.size}" id="txS"><span class="val" id="txSv">${T.size}%</span></div>
   <div class="chips"><button class="chip ${T.bold?'on':''}" id="txB">Tebal</button><button class="chip ${T.outline?'on':''}" id="txO">Garis tepi putih</button><button class="chip ${T.vert?'on':''}" id="txV">Vertikal</button></div>
   <div class="muted" style="margin-top:6px">Warna teks = warna aktif. Setelah dibuat, teks bisa digeser, diperbesar, dan diputar.</div>
   <div class="acts"><button class="btn" id="txNo">Batal</button><button class="btn pri" id="txOk">Buat</button></div>`,()=>{
    $('#txT').focus();
    $('#txS').oninput=e=>{T.size=+e.target.value;$('#txSv').textContent=T.size+'%'};
    const tg=(id,k)=>{$(id).onclick=()=>{T[k]=!T[k];$(id).classList.toggle('on',T[k])}};tg('#txB','bold');tg('#txO','outline');tg('#txV','vert');
    $('#txNo').onclick=()=>close();
    $('#txOk').onclick=async()=>{const txt=$('#txT').value;T.font=+$('#txF').value;saveST();close();if(!txt.trim())return;await placeText(txt,p,T)};
  });
}
async function placeText(txt,p,T){
  await structOp(async()=>{
    const c=newCanvas(D.w,D.h),x=c.getContext('2d');const fs=Math.max(8,Math.min(D.w,D.h)*T.size/100);
    x.font=`${T.bold?'700':'400'} ${fs}px ${FONTS[T.font][1]}`;x.textBaseline='top';x.lineJoin='round';
    const lines=txt.split('\n');const col=`rgba(${ST.color.join(',')},${ST.alpha})`;
    const draw=(s,tx,ty)=>{if(T.outline){x.strokeStyle='#fff';x.lineWidth=fs/T.ow*2;x.strokeText(s,tx,ty)}x.fillStyle=col;x.fillText(s,tx,ty)};
    if(!T.vert){lines.forEach((ln,i)=>draw(ln,p.x,p.y+i*fs*1.2))}
    else{lines.forEach((ln,i)=>{const cx=p.x-i*fs*1.25;[...ln].forEach((ch,j)=>{const w=x.measureText(ch).width;draw(ch,cx-w/2,p.y+j*fs*1.08)})})}
    const l=mkLayer('Teks: '+txt.slice(0,12));l.folder=folderOfNew();await encodeLayer(l,c);makeThumb(l,c);freeCanvas(c);L.splice(A+1,0,l);A=A+1;
  });
  startTransform();
}
/* ---------- jendela referensi ---------- */
function openReference(){$('#fileRef').click()}
function showReference(file){
  let w=$('#refWin');if(w)w.remove();
  w=document.createElement('div');w.id='refWin';const url=URL.createObjectURL(file);
  w.innerHTML=`<div class="refbar"><span style="flex:1">Referensi</span><button data-r="-">−</button><button data-r="+">+</button><button data-r="o">◐</button><button data-r="x">✕</button></div><img alt="">`;
  document.body.appendChild(w);const img=w.querySelector('img');img.src=url;
  let sz=Math.min(220,innerWidth*.55),op=1;w.style.width=sz+'px';w.style.left='10px';w.style.top='110px';
  w.querySelector('[data-r="-"]').onclick=()=>{sz=Math.max(100,sz-40);w.style.width=sz+'px'};
  w.querySelector('[data-r="+"]').onclick=()=>{sz=Math.min(innerWidth-20,sz+40);w.style.width=sz+'px'};
  w.querySelector('[data-r="o"]').onclick=()=>{op=op>.5?.5:1;w.style.opacity=op};
  w.querySelector('[data-r="x"]').onclick=()=>{w.remove();URL.revokeObjectURL(url)};
  const bar=w.querySelector('.refbar');let dr=null;
  bar.onpointerdown=e=>{if(e.target.tagName==='BUTTON')return;bar.setPointerCapture(e.pointerId);dr={x:e.clientX-w.offsetLeft,y:e.clientY-w.offsetTop}};
  bar.onpointermove=e=>{if(!dr)return;w.style.left=clamp(e.clientX-dr.x,0,innerWidth-60)+'px';w.style.top=clamp(e.clientY-dr.y,0,innerHeight-40)+'px'};
  bar.onpointerup=()=>dr=null;
  img.onclick=e=>{ // pipet dari referensi
    const r=img.getBoundingClientRect();const c=newCanvas(1,1),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;
    x.drawImage(img,(e.clientX-r.left)/r.width*img.naturalWidth,(e.clientY-r.top)/r.height*img.naturalHeight,1,1,0,0,1,1);const d=x.getImageData(0,0,1,1).data;
    ST.color=[d[0],d[1],d[2]];ST.alpha=1;pushRecent(rgbToHex(...ST.color));refreshToolUI();saveST();toast('Warna diambil dari referensi');
  };
}
/* ---------- palet dari foto ---------- */
async function paletteFromPhoto(file){
  const bmp=await createImageBitmap(file);const c=newCanvas(64,64),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,64,64);bmp.close();
  const d=x.getImageData(0,0,64,64).data;const pts=[];for(let i=0;i<d.length;i+=4)if(d[i+3]>128)pts.push([d[i],d[i+1],d[i+2]]);
  const k=8;let C=[];for(let i=0;i<k;i++)C.push(pts[Math.floor((i+.5)/k*pts.length)].slice());
  for(let it=0;it<10;it++){const S=C.map(()=>[0,0,0,0]);for(const p of pts){let bi=0,bd=1e9;C.forEach((cc,j)=>{const dd=(p[0]-cc[0])**2+(p[1]-cc[1])**2+(p[2]-cc[2])**2;if(dd<bd){bd=dd;bi=j}});const s=S[bi];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++}C=C.map((cc,j)=>S[j][3]?[S[j][0]/S[j][3],S[j][1]/S[j][3],S[j][2]/S[j][3]]:cc)}
  const hexes=[...new Set(C.map(cc=>rgbToHex(...cc)))];
  ST.palette=[...hexes,...ST.palette.filter(h=>!hexes.includes(h))].slice(0,40);saveST();toast(hexes.length+' warna dari foto ditambahkan ke palet');
  if(sheetOpen==='color')openColorSheet();
}
/* ---------- tekstur kertas ---------- */
let paperCache={key:'',c:null};
function paperPattern(kind){
  if(paperCache.key===kind)return paperCache.c;const S=512;const c=newCanvas(S,S),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,S,S);
  let seed=11;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
  if(kind==='wc'){for(let i=0;i<90;i++){x.fillStyle=`rgba(120,110,95,${.012+rnd()*.025})`;x.beginPath();x.arc(rnd()*S,rnd()*S,10+rnd()*60,0,7);x.fill()}x.filter='blur(6px)';x.drawImage(c,0,0);x.filter='none';for(let i=0;i<S*S*.25;i++){x.fillStyle=`rgba(90,80,70,${rnd()*.08})`;x.fillRect(rnd()*S,rnd()*S,1,1)}}
  else if(kind==='rough'){for(let i=0;i<S*S*.6;i++){const v=rnd();x.fillStyle=`rgba(60,55,50,${v*v*.28})`;x.fillRect(rnd()*S,rnd()*S,1+rnd()*1.5,1+rnd()*1.5)}x.filter='blur(.6px)';x.drawImage(c,0,0);x.filter='none'}
  else{for(let i=0;i<260;i++){x.strokeStyle=`rgba(120,115,105,${rnd()*.08})`;x.lineWidth=.6;x.beginPath();const a=rnd()*7,px=rnd()*S,py=rnd()*S,l=10+rnd()*40;x.moveTo(px,py);x.lineTo(px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}for(let i=0;i<S*S*.1;i++){x.fillStyle=`rgba(100,95,90,${rnd()*.06})`;x.fillRect(rnd()*S,rnd()*S,1,1)}}
  paperCache={key:kind,c};return c;
}
function drawPaper(c,w,h,scale=1){
  const P=ST.paper;if(!P||P.kind==='none')return;const pat=c.createPattern(paperPattern(P.kind),'repeat');if(scale!==1)pat.setTransform(new DOMMatrix().scale(scale));
  c.save();c.globalCompositeOperation='multiply';c.globalAlpha=P.k;c.fillStyle=pat;c.fillRect(0,0,w,h);c.restore();
}
function openPaperSheet(){
  const P=ST.paper||(ST.paper={kind:'none',k:.7,exp:false});
  const ch=(v,l)=>`<button class="chip ${P.kind===v?'on':''}" data-pk="${v}">${l}</button>`;
  openSheet('Tekstur Kertas',`<div class="chips">${ch('none','Tanpa')}${ch('wc','Kertas cat air')}${ch('rough','Kasar')}${ch('smooth','Halus berserat')}</div>
   <div class="row"><label>Kekuatan</label><input type="range" min="10" max="100" value="${Math.round(P.k*100)}" id="ppK"></div>
   <div class="toggles"><button class="chip ${P.exp?'on':''}" id="ppE">Ikut disimpan saat ekspor PNG</button></div>
   <p class="muted">Tekstur hanya tampilan di atas kanvas, tidak mengubah layer.</p>`,sh=>{
    sh.querySelectorAll('[data-pk]').forEach(b=>b.onclick=()=>{P.kind=b.dataset.pk;saveST();requestRender();openPaperSheet()});
    $('#ppK').oninput=e=>{P.k=e.target.value/100;requestRender();saveST()};
    $('#ppE').onclick=()=>{P.exp=!P.exp;$('#ppE').classList.toggle('on',P.exp);saveST()};
  },'paper');
}
/* ---------- overlay & registrasi ---------- */
function renderExtrasOverlay(c){
  drawPaper(c,D.w,D.h,Math.max(1,Math.min(D.w,D.h)/1500));
  if(BL){c.save();c.globalAlpha=.85;drawBalloon(c,BL,Math.max(2,Math.min(D.w,D.h)/250*ST.balloon.line));c.restore()}
}
TOOLH.balloon=BALLOON_TOOL;
TOOLH.text={down:p=>{TEXT_TOOL._p=p},move:()=>{},up:c=>TEXT_TOOL.up(c),cancel:()=>{}};
TOOL_LIST.push(['text','Teks','i-text'],['balloon','Balon Dialog','i-balloon'],['panel','Panel Komik','i-panel',()=>openPanelSheet()],['ref','Gambar Referensi','i-img',()=>openReference()],['paper','Tekstur Kertas','i-paper',()=>openPaperSheet()],['tlv','Video Timelapse','i-film',()=>exportTimelapse()]);
TOOL_OPTS_EXTRA={
  balloon(el){const B=ST.balloon;const c=(g,v,l,cur)=>`<button class="chip ${cur===v?'on':''}" data-${g}="${v}">${l}</button>`;
    el.innerHTML=`<div class="chips">${c('bk','oval','Oval',B.kind)}${c('bk','kotak','Kotak',B.kind)}${c('bk','awan','Awan pikiran',B.kind)}${c('bk','teriak','Teriakan',B.kind)}</div>
    <div class="chips">${c('bt','kiri','Ekor kiri',B.tail)}${c('bt','kanan','Ekor kanan',B.tail)}${c('bt','none','Tanpa ekor',B.tail)}</div>
    <label>Tebal garis <input type="range" min=".5" max="4" step=".25" value="${B.line}" id="bLw"></label><div class="muted">Tarik di kanvas untuk membuat balon.</div>`;
    el.querySelectorAll('[data-bk]').forEach(b=>b.onclick=()=>{B.kind=b.dataset.bk;saveST();renderToolOpts()});
    el.querySelectorAll('[data-bt]').forEach(b=>b.onclick=()=>{B.tail=b.dataset.bt;saveST();renderToolOpts()});
    $('#bLw').oninput=e=>{B.line=+e.target.value;saveST()}},
  text(el){el.innerHTML='<div class="muted">Ketuk kanvas di tempat teks ingin diletakkan.</div>'},
};
var TOOL_OPTS_EXTRA;
addEventListener('DOMContentLoaded',()=>{
  Object.assign(TOOL_OPTS,TOOL_OPTS_EXTRA);
  ST.balloon=ST.balloon||{kind:'oval',tail:'kiri',line:1.5};
  $('#fileRef').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)showReference(f)};
  $('#filePal').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)paletteFromPhoto(f)};
});
