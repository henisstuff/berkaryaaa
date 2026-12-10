'use strict';
/* ===== Seleksi, Transform, Smudge, Penggaris, Simetri ===== */
const SEL={on:false,box:null,ov:null};
let SLD=null;   // seleksi yang sedang digambar
let TF=null;    // transform aktif
let SM=null;    // smudge aktif
let TFD=null;   // drag transform
function selActive(){return SEL.on&&R.sel}
function ensureSel(){if(!R.sel||R.sel.width!==D.w||R.sel.height!==D.h){freeCanvas(R.sel);R.sel=newCanvas(D.w,D.h)}return R.sel}
function resetSel(){SEL.on=false;SEL.box=null;if(SEL.ov){freeCanvas(SEL.ov);SEL.ov=null}SLD=null}
function selFinish(){
  const b=contentBox(R.sel);SEL.box=b;SEL.on=!!b;
  if(SEL.ov){freeCanvas(SEL.ov);SEL.ov=null}
  if(SEL.on){const s=Math.min(1,600/Math.max(D.w,D.h));const o=newCanvas(D.w*s,D.h*s),x=o.getContext('2d');x.fillStyle='rgba(10,10,40,.38)';x.fillRect(0,0,o.width,o.height);x.globalCompositeOperation='destination-out';x.drawImage(R.sel,0,0,o.width,o.height);SEL.ov=o}
  requestRender();renderToolOpts();
}
function selCombine(draw){
  ensureSel();const t=newCanvas(D.w,D.h),tx=t.getContext('2d');tx.fillStyle='#000';draw(tx);
  const x=R.sel.getContext('2d');x.save();
  const op=SEL.on?ST.selOp:'replace';
  if(op==='replace'){x.clearRect(0,0,D.w,D.h);x.drawImage(t,0,0)}
  else if(op==='add')x.drawImage(t,0,0);
  else{x.globalCompositeOperation='destination-out';x.drawImage(t,0,0)}
  x.restore();freeCanvas(t);selFinish();
}
function selectAll(){ensureSel();const x=R.sel.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,D.w,D.h);selFinish()}
function selInvert(){if(!SEL.on){selectAll();return}const t=newCanvas(D.w,D.h),tx=t.getContext('2d');tx.fillStyle='#000';tx.fillRect(0,0,D.w,D.h);tx.globalCompositeOperation='destination-out';tx.drawImage(R.sel,0,0);const x=R.sel.getContext('2d');x.clearRect(0,0,D.w,D.h);x.drawImage(t,0,0);freeCanvas(t);selFinish()}
function deselect(){resetSel();requestRender();renderToolOpts()}
function selPx(fn){
  if(!SEL.on){toast('Belum ada area yang dipilih');return}
  const l=act();const r=SEL.box;const before=copyRegion(l.canvas,r);const x=l.canvas.getContext('2d');x.save();fn(x,r);x.restore();
  pushUndo({t:'px',id:l.id,r,before,after:copyRegion(l.canvas,r)});updateGroupRect(r);requestRender();markDirty();
}
function selClearContent(){selPx((x,r)=>{x.globalCompositeOperation='destination-out';x.drawImage(R.sel,r.x,r.y,r.w,r.h,r.x,r.y,r.w,r.h)})}
function selFillColor(){selPx((x,r)=>{const t=copyRegion(R.sel,r),tx=t.getContext('2d');tx.globalCompositeOperation='source-in';tx.fillStyle=`rgba(${ST.color.join(',')},${ST.alpha})`;tx.fillRect(0,0,r.w,r.h);x.globalCompositeOperation=act().alphaLock?'source-atop':'source-over';x.drawImage(t,r.x,r.y);freeCanvas(t)})}
function selDown(p){if(ST.selMode==='wand'){SLD={mode:'wand',p};return}SLD={mode:ST.selMode,a:p,b:p,pts:[p]};requestRender()}
function selMove(p){if(!SLD||SLD.mode==='wand')return;SLD.b=p;if(SLD.mode==='lasso'){const l=SLD.pts[SLD.pts.length-1];if(Math.hypot(p.x-l.x,p.y-l.y)*viewScale()>3)SLD.pts.push(p)}requestRender()}
async function selUp(){
  const s=SLD;SLD=null;if(!s)return;
  if(s.mode==='rect'){const x0=Math.min(s.a.x,s.b.x),y0=Math.min(s.a.y,s.b.y),w=Math.abs(s.b.x-s.a.x),h=Math.abs(s.b.y-s.a.y);if(w*viewScale()<4||h*viewScale()<4){if(ST.selOp==='replace')deselect();return}selCombine(x=>x.fillRect(x0,y0,w,h))}
  else if(s.mode==='lasso'){if(s.pts.length<3){if(ST.selOp==='replace')deselect();return}selCombine(x=>{x.beginPath();s.pts.forEach((q,i)=>i?x.lineTo(q.x,q.y):x.moveTo(q.x,q.y));x.closePath();x.fill()})}
  else if(s.mode==='wand'){
    setBusy(true,'Memilih area…');await raf();
    try{const res=await regionAt(s.p);if(!res)return;const {reg,x0,y0,x1,y1}=res;const bw=x1-x0+1,bh=y1-y0+1;const img=new ImageData(bw,bh);const o=img.data;
      for(let yy=0;yy<bh;yy++){const ro=(yy+y0)*D.w+x0;for(let xx=0;xx<bw;xx++)if(reg[ro+xx])o[(yy*bw+xx)*4+3]=255}
      const t=newCanvas(bw,bh);t.getContext('2d').putImageData(img,0,0);selCombine(x=>x.drawImage(t,x0,y0));freeCanvas(t)}
    finally{setBusy(false)}
  }
  requestRender();
}
function renderSelOverlay(c){
  const vs=viewScale();
  if(SEL.on&&SEL.ov){c.drawImage(SEL.ov,0,0,D.w,D.h);const b=SEL.box;c.save();c.lineWidth=1.5/vs;c.setLineDash([6/vs,4/vs]);c.strokeStyle='#fff';c.strokeRect(b.x,b.y,b.w,b.h);c.lineDashOffset=6/vs;c.strokeStyle='#000';c.strokeRect(b.x,b.y,b.w,b.h);c.restore()}
  if(SLD&&SLD.mode!=='wand'){c.save();c.lineWidth=1.5/vs;c.setLineDash([6/vs,4/vs]);c.strokeStyle='#0088ff';c.beginPath();
    if(SLD.mode==='rect')c.rect(Math.min(SLD.a.x,SLD.b.x),Math.min(SLD.a.y,SLD.b.y),Math.abs(SLD.b.x-SLD.a.x),Math.abs(SLD.b.y-SLD.a.y));
    else{SLD.pts.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y))}
    c.stroke();c.restore()}
}

/* ---------- Transform ---------- */
function tfMatrix(){return new DOMMatrix().translate(TF.cx,TF.cy).rotate(TF.rot).scale(TF.sx*(TF.fh?-1:1),TF.sy*(TF.fv?-1:1))}
function startTransform(){
  if(TF||busyN)return;
  const l=act();if(l.type==='adjust'||l.type==='folder'){toast('Layer ini tidak bisa di-transform');return}
  const box=selActive()?SEL.box:contentBox(l.canvas);
  if(!box){toast('Layer ini masih kosong');return}
  const before=copyRegion(l.canvas,{x:0,y:0,w:D.w,h:D.h});
  const img=copyRegion(l.canvas,box);
  const x=l.canvas.getContext('2d');
  if(selActive()){const ix=img.getContext('2d');ix.globalCompositeOperation='destination-in';ix.drawImage(R.sel,box.x,box.y,box.w,box.h,0,0,box.w,box.h);x.save();x.globalCompositeOperation='destination-out';x.drawImage(R.sel,0,0);x.restore()}
  else x.clearRect(box.x,box.y,box.w,box.h);
  TF={img,w:box.w,h:box.h,box,cx:box.x+box.w/2,cy:box.y+box.h/2,sx:1,sy:1,rot:0,fh:false,fv:false,before,id:l.id,vec:l.type==='vector',vecBefore:l.type==='vector'?l.strokes:undefined};
  ST.tool='transform';refreshToolUI();
  updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender();
}
function tfView(r){
  const l=act();const s=ensureScratch(r.w,r.h),x=s.getContext('2d');
  x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,r.w,r.h);
  x.drawImage(l.canvas,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
  x.setTransform(new DOMMatrix().translate(-r.x,-r.y).multiply(tfMatrix()));x.imageSmoothingQuality='high';
  x.drawImage(TF.img,-TF.w/2,-TF.h/2);x.setTransform(1,0,0,1,0,0);
  return{img:s,sx:0,sy:0};
}
function tfCornersDoc(){const m=tfMatrix(),w=TF.w/2,h=TF.h/2;return[[-w,-h],[w,-h],[w,h],[-w,h]].map(([a,b])=>m.transformPoint(new DOMPoint(a,b)))}
function tfHandles(){
  const cs=tfCornersDoc().map(p=>M.transformPoint(p));
  const top={x:(cs[0].x+cs[1].x)/2,y:(cs[0].y+cs[1].y)/2};const ctr=M.transformPoint(new DOMPoint(TF.cx,TF.cy));
  let vx=top.x-ctr.x,vy=top.y-ctr.y;const L0=Math.hypot(vx,vy)||1;vx/=L0;vy/=L0;
  return{cs,rot:{x:top.x+vx*38,y:top.y+vy*38},top,ctr};
}
function renderTF(c){
  if(!TF)return;const H=tfHandles();
  c.save();c.setTransform(DPR,0,0,DPR,0,0);c.strokeStyle='#0088ff';c.lineWidth=1.5;c.beginPath();H.cs.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();
  c.beginPath();c.moveTo(H.top.x,H.top.y);c.lineTo(H.rot.x,H.rot.y);c.stroke();
  c.fillStyle='#fff';for(const p of[...H.cs,H.rot]){c.beginPath();c.arc(p.x,p.y,9,0,7);c.fill();c.stroke()}
  c.restore();
}
function tfDown(ev){
  if(!TF)return;const H=tfHandles();const px=ev.clientX,py=ev.clientY;const near=(p)=>Math.hypot(p.x-px,p.y-py)<26;
  if(near(H.rot))TFD={mode:'rot',a0:Math.atan2(py-H.ctr.y,px-H.ctr.x),rot0:TF.rot};
  else{const ci=H.cs.findIndex(near);if(ci>=0)TFD={mode:'scale',d0:Math.hypot(px-H.ctr.x,py-H.ctr.y),sx0:TF.sx,sy0:TF.sy};else{const p=toCanvas(px,py);TFD={mode:'move',p0:p,cx0:TF.cx,cy0:TF.cy}}}
}
function tfMove(ev){
  if(!TF||!TFD)return;const H=tfHandles();const px=ev.clientX,py=ev.clientY;
  if(TFD.mode==='move'){const p=toCanvas(px,py);TF.cx=TFD.cx0+p.x-TFD.p0.x;TF.cy=TFD.cy0+p.y-TFD.p0.y}
  else if(TFD.mode==='scale'){const k=Math.hypot(px-H.ctr.x,py-H.ctr.y)/Math.max(1,TFD.d0);TF.sx=Math.max(.02,TFD.sx0*k);TF.sy=Math.max(.02,TFD.sy0*k)}
  else{let a=TFD.rot0+(Math.atan2(py-H.ctr.y,px-H.ctr.x)-TFD.a0)*180/Math.PI;if(flipped)a=TFD.rot0-(Math.atan2(py-H.ctr.y,px-H.ctr.x)-TFD.a0)*180/Math.PI;const sn=Math.round(a/45)*45;if(Math.abs(a-sn)<3)a=sn;TF.rot=a}
  tfFrame();
}
let tfRaf=0;function tfFrame(){if(tfRaf)return;tfRaf=requestAnimationFrame(()=>{tfRaf=0;if(TF){updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender()}})}
function tfUp(){TFD=null}
function commitTransform(){
  if(!TF)return;const T=TF;const l=L.find(x=>x.id===T.id)||act();const x=l.canvas.getContext('2d');
  if(T.vec&&typeof vecTransform==='function'){vecTransform(l,tfMatrix(),T)}
  else{x.save();x.setTransform(tfMatrix());x.imageSmoothingQuality='high';x.drawImage(T.img,-T.w/2,-T.h/2);x.restore()}
  const cs=tfCornersDoc();let x0=T.box.x,y0=T.box.y,x1=T.box.x+T.box.w,y1=T.box.y+T.box.h;cs.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y)});
  const r=clipRect({x:x0-2,y:y0-2,w:x1-x0+4,h:y1-y0+4});
  TF=null;TFD=null;
  if(r)pushUndo({t:'px',id:l.id,r,before:copyRegion(T.before,r),after:copyRegion(l.canvas,r),vecBefore:T.vecBefore,vecAfter:l.strokes?JSON.parse(JSON.stringify(l.strokes)):undefined});
  freeCanvas(T.before);freeCanvas(T.img);
  if(SEL.on)deselect();
  ST.tool='brush';refreshToolUI();
  updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender();markDirty();
}
function cancelTransform(){
  if(!TF)return;const T=TF;TF=null;TFD=null;const l=L.find(x=>x.id===T.id)||act();const x=l.canvas.getContext('2d');x.clearRect(0,0,D.w,D.h);x.drawImage(T.before,0,0);freeCanvas(T.before);freeCanvas(T.img);
  ST.tool='brush';refreshToolUI();updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender();
}

/* ---------- Smudge ---------- */
let smMask=null;
function smDown(p){
  const l=act();if(l.type==='adjust'){toast('Pilih layer gambar');return}
  ensureRasterLayer(l);
  const s=Math.max(2,Math.ceil(ST.smudgeSize));
  if(!smMask||smMask.width!==s){freeCanvas(smMask);smMask=newCanvas(s,s);const x=smMask.getContext('2d');const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.5,'rgba(0,0,0,.8)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,s,s)}
  SM={last:p,s,before:copyRegion(l.canvas,{x:0,y:0,w:D.w,h:D.h}),box:null,patch:newCanvas(s,s),t0:performance.now(),screenLen:0,lastScreen:null};
}
function smMove(p,ev){
  if(!SM)return;const S=SM;const l=act();const ac=l.canvas.getContext('2d');const s=S.s,str=ST.smudgeStr;
  if(ev){if(S.lastScreen)S.screenLen+=Math.hypot(ev.clientX-S.lastScreen.x,ev.clientY-S.lastScreen.y);S.lastScreen={x:ev.clientX,y:ev.clientY}}
  const d=Math.hypot(p.x-S.last.x,p.y-S.last.y);const step=Math.max(1,s*.12);const n=Math.floor(d/step);if(!n)return;
  const px=S.patch.getContext('2d');let fx0=1e9,fy0=1e9,fx1=-1e9,fy1=-1e9;
  for(let i=1;i<=n;i++){
    const q={x:S.last.x+(p.x-S.last.x)*i/n,y:S.last.y+(p.y-S.last.y)*i/n};const prev=i===1?S.last:{x:S.last.x+(p.x-S.last.x)*(i-1)/n,y:S.last.y+(p.y-S.last.y)*(i-1)/n};
    px.globalCompositeOperation='source-over';px.clearRect(0,0,s,s);px.drawImage(l.canvas,prev.x-s/2,prev.y-s/2,s,s,0,0,s,s);px.globalCompositeOperation='destination-in';px.drawImage(smMask,0,0);
    ac.save();
    if(l.alphaLock){ac.globalCompositeOperation='source-atop';ac.globalAlpha=str;ac.drawImage(S.patch,q.x-s/2,q.y-s/2)}
    else{ac.globalAlpha=str;ac.globalCompositeOperation='destination-out';ac.drawImage(smMask,q.x-s/2,q.y-s/2);ac.globalCompositeOperation='lighter';ac.drawImage(S.patch,q.x-s/2,q.y-s/2)}
    ac.restore();
    fx0=Math.min(fx0,q.x-s/2);fy0=Math.min(fy0,q.y-s/2);fx1=Math.max(fx1,q.x+s/2);fy1=Math.max(fy1,q.y+s/2);
  }
  S.last={x:S.last.x+(p.x-S.last.x)*n/n,y:S.last.y+(p.y-S.last.y)*n/n};
  const b=S.box;S.box=b?{x0:Math.min(b.x0,fx0),y0:Math.min(b.y0,fy0),x1:Math.max(b.x1,fx1),y1:Math.max(b.y1,fy1)}:{x0:fx0,y0:fy0,x1:fx1,y1:fy1};
  updateGroupRect({x:fx0-1,y:fy0-1,w:fx1-fx0+2,h:fy1-fy0+2});requestRender();
}
function smUp(cancel){
  const S=SM;SM=null;if(!S)return;const l=act();
  if(S.box){const r=clipRect({x:S.box.x0-2,y:S.box.y0-2,w:S.box.x1-S.box.x0+4,h:S.box.y1-S.box.y0+4});
    if(r){if(cancel){const x=l.canvas.getContext('2d');x.clearRect(r.x,r.y,r.w,r.h);x.drawImage(S.before,r.x,r.y,r.w,r.h,r.x,r.y,r.w,r.h);updateGroupRect(r)}
      else{pushUndo({t:'px',id:l.id,r,before:copyRegion(S.before,r),after:copyRegion(l.canvas,r)});markDirty();timelapseTick()}}}
  freeCanvas(S.before);freeCanvas(S.patch);requestRender();
}

/* ---------- Penggaris ---------- */
function rulerUpdate(p){
  const S=SK;if(!S||ST.ruler==='off')return false;const a=S.start;
  if(ST.ruler==='line')S.shape={type:'line',a,b:p};
  else if(ST.ruler==='ellipse')S.shape={type:'ellipse',cx:a.x,cy:a.y,rx:Math.max(1,Math.abs(p.x-a.x)),ry:Math.max(1,Math.abs(p.y-a.y))};
  else if(ST.ruler==='circle'){const r=Math.max(1,Math.hypot(p.x-a.x,p.y-a.y));S.shape={type:'ellipse',cx:a.x,cy:a.y,rx:r,ry:r}}
  else if(ST.ruler==='rect')S.shape={type:'rect',x0:Math.min(a.x,p.x),y0:Math.min(a.y,p.y),x1:Math.max(a.x,p.x),y1:Math.max(a.y,p.y)};
  redrawShape();return true;
}
/* ---------- Simetri: garis bantu ---------- */
function renderSymGuides(c){
  const s=ST.sym;if(!s||s.mode==='none')return;const cx=s.cx*D.w,cy=s.cy*D.h,vs=viewScale();
  c.save();c.strokeStyle='rgba(0,136,255,.7)';c.lineWidth=1.5/vs;c.setLineDash([8/vs,6/vs]);c.beginPath();
  if(s.mode==='v'||s.mode==='vh'){c.moveTo(cx,0);c.lineTo(cx,D.h)}
  if(s.mode==='h'||s.mode==='vh'){c.moveTo(0,cy);c.lineTo(D.w,cy)}
  if(s.mode==='kal'){const n=s.n||6,R0=Math.hypot(D.w,D.h);for(let i=0;i<n;i++){const a=i*2*Math.PI/n-Math.PI/2;c.moveTo(cx,cy);c.lineTo(cx+Math.cos(a)*R0,cy+Math.sin(a)*R0)}}
  c.stroke();c.setLineDash([]);c.fillStyle='#0088ff';c.beginPath();c.arc(cx,cy,6/vs,0,7);c.fill();c.restore();
}
function openRulerSheet(){
  const s=ST.sym;
  const chip=(grp,val,label,cur)=>`<button class="chip ${cur===val?'on':''}" data-${grp}="${val}">${label}</button>`;
  openSheet('Penggaris & Simetri',`
   <div class="muted" style="margin-bottom:6px">Penggaris (setiap goresan jadi bentuk rapi)</div>
   <div class="chips">${chip('ru','off','Mati',ST.ruler)}${chip('ru','line','Garis lurus',ST.ruler)}${chip('ru','circle','Lingkaran',ST.ruler)}${chip('ru','ellipse','Elips',ST.ruler)}${chip('ru','rect','Kotak',ST.ruler)}</div>
   <div class="muted" style="margin:14px 0 6px">Simetri</div>
   <div class="chips">${chip('sy','none','Mati',s.mode)}${chip('sy','v','Cermin vertikal',s.mode)}${chip('sy','h','Cermin horizontal',s.mode)}${chip('sy','vh','Empat arah',s.mode)}${chip('sy','kal','Kaleidoskop',s.mode)}</div>
   <div class="row"><label>Jumlah sisi</label><input type="range" min="2" max="12" value="${s.n}" id="syN"><span class="val" id="syNV">${s.n}</span></div>
   <div class="row"><label>Pusat X</label><input type="range" min="0" max="100" value="${Math.round(s.cx*100)}" id="syX"><span class="val">%</span></div>
   <div class="row"><label>Pusat Y</label><input type="range" min="0" max="100" value="${Math.round(s.cy*100)}" id="syY"><span class="val">%</span></div>
   <button class="btn" id="syC">Pusat ke tengah</button>`,sh=>{
     sh.querySelectorAll('[data-ru]').forEach(b=>b.onclick=()=>{ST.ruler=b.dataset.ru;saveST();openRulerSheet();updateTopIcons()});
     sh.querySelectorAll('[data-sy]').forEach(b=>b.onclick=()=>{ST.sym.mode=b.dataset.sy;saveST();requestRender();openRulerSheet();updateTopIcons()});
     $('#syN').oninput=e=>{ST.sym.n=+e.target.value;$('#syNV').textContent=ST.sym.n;requestRender();saveST()};
     $('#syX').oninput=e=>{ST.sym.cx=e.target.value/100;requestRender();saveST()};
     $('#syY').oninput=e=>{ST.sym.cy=e.target.value/100;requestRender();saveST()};
     $('#syC').onclick=()=>{ST.sym.cx=.5;ST.sym.cy=.5;saveST();requestRender();openRulerSheet()};
   },'ruler');
}
function updateTopIcons(){const b=$('#bRuler');if(b)b.classList.toggle('on',ST.ruler!=='off'||(ST.sym&&ST.sym.mode!=='none'))}
/* ---------- Registry alat non-kuas ---------- */
const TOOLH={
  smudge:{down:(p,e)=>smDown(p),move:(p,e)=>smMove(p,e),up:c=>smUp(c),cancel:()=>smUp(true),age:()=>SM?{t0:SM.t0,len:SM.screenLen}:null},
  select:{down:p=>selDown(p),move:p=>selMove(p),up:c=>{if(c){SLD=null;requestRender()}else selUp()},cancel:()=>{SLD=null;requestRender()}},
  transform:{down:(p,e)=>tfDown(e),move:(p,e)=>tfMove(e),up:()=>tfUp(),cancel:()=>tfUp()},
};
const TOOL_LIST=[
  ['brush','Kuas','i-brush'],['eraser','Penghapus','i-eraser'],['smudge','Smudge (Noda)','i-smudge'],['fill','Ember Cat','i-fill'],['picker','Pipet','i-pick'],
  ['select','Seleksi','i-select'],['transform','Transform','i-move'],
  ['mannequin','Manekin 3D','i-person',()=>openMannequin()],['fxs','Filter FX','i-fx',()=>openFxSheet()],
];
function openToolsSheet(){
  openSheet('Alat',`<div class="toolgrid">${TOOL_LIST.map(([id,n,ic])=>`<button class="tg ${ST.tool===id?'on':''}" data-t="${id}"><svg><use href="#${ic}"/></svg><span>${n}</span></button>`).join('')}</div>`,sh=>{
    sh.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{closeSheet();pickTool(b.dataset.t)});
  },'tools');
}
function pickTool(t){
  if(TF&&t!=='transform')commitTransform();
  const ex=TOOL_LIST.find(x=>x[0]===t);
  if(ex&&ex[3]){ex[3]();return}
  if(t==='transform'){startTransform();return}
  setTool(t);
}
