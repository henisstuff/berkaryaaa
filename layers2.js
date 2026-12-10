'use strict';
/* ===================== Folder, layer vektor, panel layer ===================== */
function fold(id){return id&&D&&D.folders?D.folders.find(f=>f.id===id):null}
function vis(l){if(!l.visible)return false;const f=fold(l.folder);return!f||f.visible}
function opa(l){const f=fold(l.folder);return l.opacity*(f?f.opacity:1)}
function folderOfNew(){const l=act();return l?l.folder||null:null}
async function newFolder(){
  await structOp(async()=>{D.folders=D.folders||[];const f={id:uid(),name:'Folder '+(D.folders.length+1),visible:true,opacity:1,open:true};D.folders.push(f);act().folder=f.id});
}
function fixFolders(){ // pastikan anggota folder berdekatan; yang terpisah dikeluarkan
  if(!D.folders)return;
  for(const f of D.folders){const idx=L.map((l,i)=>l.folder===f.id?i:-1).filter(i=>i>=0);if(!idx.length)continue;
    for(let k=1;k<idx.length;k++)if(idx[k]!==idx[k-1]+1){for(let j=idx[k-1]+1;j<idx[k];j++)L[j].folder=f.id}}
  D.folders=D.folders.filter(f=>L.some(l=>l.folder===f.id));
}
async function moveToFolder(){
  const fs=D.folders||[];const l=act();
  const choice=await chooseBox('Pindahkan "'+l.name+'"',[...(l.folder?[['__none','Keluarkan dari folder']]:[]),...fs.filter(f=>f.id!==l.folder).map(f=>[f.id,'Masuk ke '+f.name]),['__new','Buat folder baru berisi layer ini']]);
  if(!choice)return;
  if(choice==='__new'){if(l.folder){await structOp(async()=>{l.folder=null;relocate(l)});}return newFolder()}
  await structOp(async()=>{
    if(choice==='__none'){l.folder=null;relocate(l);return}
    const [m]=L.splice(A,1);const mem=L.map((x,i)=>x.folder===choice?i:-1).filter(i=>i>=0);const at=Math.max(...mem)+1;m.folder=choice;L.splice(at,0,m);A=at;
  });
}
function relocate(l){ // keluarkan layer dari tengah folder: taruh tepat di atas folder lamanya
  const i=L.indexOf(l);const nb=L[i+1],pb=L[i-1];
  if(nb&&pb&&nb.folder&&nb.folder===pb.folder){const fid=nb.folder;let top=i+1;while(top+1<L.length&&L[top+1].folder===fid)top++;L.splice(i,1);L.splice(top,0,l);A=top}
}
function folderSettings(fid){
  const f=fold(fid);if(!f)return;
  const close=modal(`<h3>Folder</h3><input id="fName" style="width:100%" value="${esc(f.name)}">
   <div class="row"><label>Opasitas</label><input type="range" min="0" max="100" value="${Math.round(f.opacity*100)}" id="fOp"><span class="val" id="fOpV">${Math.round(f.opacity*100)}%</span></div>
   <div class="acts"><button class="btn danger" id="fUn">Bubarkan</button><div style="flex:1"></div><button class="btn" id="fNo">Batal</button><button class="btn pri" id="fOk">Simpan</button></div>`,()=>{
    $('#fOp').oninput=e=>$('#fOpV').textContent=e.target.value+'%';
    $('#fNo').onclick=()=>close();
    $('#fOk').onclick=async()=>{const nm=$('#fName').value.trim().slice(0,40)||f.name,op=+$('#fOp').value/100;close();await structOp(async()=>{f.name=nm;f.opacity=op})};
    $('#fUn').onclick=async()=>{close();await structOp(async()=>{L.forEach(l=>{if(l.folder===fid)l.folder=null});D.folders=D.folders.filter(x=>x.id!==fid)})};
  });
}
async function toggleFolderVis(fid){const f=fold(fid);if(!f)return;await structOp(async()=>{f.visible=!f.visible})}
function toggleFolderOpen(fid){const f=fold(fid);if(!f)return;f.open=!f.open;renderLayerPanel();scheduleSave()}

/* ---------- layer vektor ---------- */
function vecAddStroke(l,S){
  const pts=S.path.map(p=>[Math.round(p.x*10)/10,Math.round(p.y*10)/10,Math.round(p.p*100)/100]);
  const {id,name,cat,...bb}=S.b;
  l.strokes=(l.strokes||[]).concat([{pts,b:bb,size:S.size,color:S.color,alpha:S.alpha,op:S.op}]);
}
function rasterVec(l){
  const c=l.canvas;if(!c)return;const cx=c.getContext('2d');cx.clearRect(0,0,D.w,D.h);
  const saveSK=SK,saveStroke=R.stroke,saveSel=SEL.on,saveSym=ST.sym;
  R.stroke=R.tmp;SEL.on=false;ST.sym={mode:'none'};
  try{
    for(const st of l.strokes||[]){
      const t=R.tmp.getContext('2d');t.setTransform(1,0,0,1,0,0);t.clearRect(0,0,D.w,D.h);
      SK={b:st.b,size:st.size,color:st.color,erase:false,op:st.op,alpha:st.alpha,path:[],total:0,dabLen:-1,idx:0,bbox:null,margin:styleMargin(st.b,st.size),noRender:true,shape:null};
      SK.stamps=st.b.pixel?null:buildStamps(st.b,st.color,st.size*1.05);
      for(const [x,y,p] of st.pts){pushPath(x,y,null);SK.path[SK.path.length-1].p=p}
      if(!SK.path.length)continue;
      processStroke(true);
      const bb=SK.bbox;if(!bb)continue;const r=clipRect({x:bb.x0-2,y:bb.y0-2,w:bb.x1-bb.x0+4,h:bb.y1-bb.y0+4});if(!r)continue;
      const src=strokeSrc(r);cx.save();cx.globalCompositeOperation=st.op==='destination-out'?'destination-out':st.op;cx.globalAlpha=st.alpha;cx.drawImage(src.img,src.sx,src.sy,r.w,r.h,r.x,r.y,r.w,r.h);cx.restore();
    }
  }finally{SK=saveSK;R.stroke=saveStroke;SEL.on=saveSel;ST.sym=saveSym;R.tmp.getContext('2d').clearRect(0,0,D.w,D.h);stampCache.key=''}
}
function vecTransform(l,m,T){
  const det=Math.sqrt(Math.abs(m.a*m.d-m.b*m.c))||1;
  const inv=new DOMMatrix().translate(T.box.x+T.box.w/2,T.box.y+T.box.h/2);// pusat asal
  const full=m.multiply(inv.inverse());
  l.strokes=(l.strokes||[]).map(st=>({...st,size:st.size*det,pts:st.pts.map(([x,y,p])=>{const q=full.transformPoint(new DOMPoint(x,y));return[Math.round(q.x*10)/10,Math.round(q.y*10)/10,p]})}));
  rasterVec(l);
}
function vecEraseCommit(S){
  const l=act();const r0=S.size/2;const P=S.path;
  const E=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[i+1]||a;const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(1,r0/2)));for(let k=0;k<n;k++)E.push([a.x+(b.x-a.x)*k/n,a.y+(b.y-a.y)*k/n])}
  const segD=(px,py,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy;let t=L2?((px-ax)*dx+(py-ay)*dy)/L2:0;t=t<0?0:t>1?1:t;const qx=ax+dx*t-px,qy=ay+dy*t-py;return qx*qx+qy*qy};
  const hit=st=>{const rr=r0+st.size/2,r2=rr*rr;const p=st.pts;for(let i=0;i<p.length;i++){const a=p[i],b=p[i+1]||a;for(const [ex,ey] of E)if(segD(ex,ey,a[0],a[1],b[0],b[1])<r2)return true}return false};
  const vb=l.strokes||[];const va=vb.filter(st=>!hit(st));
  clearStrokeCanvas();SK=null;
  const r={x:0,y:0,w:D.w,h:D.h};const before=copyRegion(l.canvas,r);
  l.strokes=va;rasterVec(l);
  pushUndo({t:'px',id:l.id,r,before,after:copyRegion(l.canvas,r),vecBefore:vb,vecAfter:va});
  updateGroupRect(r);requestRender();markDirty();
  if(vb.length!==va.length)toast(`${vb.length-va.length} garis vektor dihapus`);
}

/* ---------- tambah layer (pilihan tipe) ---------- */
async function addLayerMenu(){
  const c=await chooseBox('Tambah',[['raster','Layer biasa'],['vector','Layer vektor (garis tetap tajam saat di-transform)'],['adjust','Adjustment layer'],['folder','Folder baru (berisi layer ini)']]);
  if(!c)return;
  if(c==='raster')return addLayer();
  if(c==='folder')return newFolder();
  if(c==='vector')return structOp(async()=>{const l=mkLayer('Vektor '+(L.length+1));l.type='vector';l.strokes=[];l.folder=folderOfNew();L.splice(A+1,0,l);A=A+1});
  if(c==='adjust'){const k=await chooseBox('Jenis adjustment',Object.entries(ADJ_KINDS).map(([k,v])=>[k,v.name]));if(!k)return;
    await structOp(async()=>{const l=mkLayer(ADJ_KINDS[k].name);l.type='adjust';const P={};ADJ_KINDS[k].ps.forEach(p=>P[p[0]]=p[4]);l.adj={kind:k,P};l.folder=folderOfNew();L.splice(A+1,0,l);A=A+1});
    openAdjSheet(A);}
}
function chooseBox(title,opts){return new Promise(res=>{const close=modal(`<h3>${esc(title)}</h3>${opts.map(([v,n])=>`<button class="menuitem" data-v="${esc(v)}">${esc(n)}</button>`).join('')}<div class="acts"><button class="btn" id="cbNo">Batal</button></div>`,()=>{document.querySelectorAll('#modalHost [data-v]').forEach(b=>b.onclick=()=>{close();res(b.dataset.v)});$('#cbNo').onclick=()=>{close();res(null)}})})}

/* ---------- panel layer ---------- */
const ICON_ADJ='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 010 18z" fill="currentColor"/></svg>';
function renderLayerPanel(){
  if(sheetOpen!=='layers'||!D)return;
  const list=$('#layerList');let html='';let lastF=undefined;
  for(let i=L.length-1;i>=0;i--){
    const l=L[i];const f=fold(l.folder);
    if(l.folder&&l.folder!==lastF&&f){html+=`<div class="frow" data-f="${f.id}"><button class="ib" data-fo="${f.id}">${f.open?'▾':'▸'}</button><svg style="flex:none"><use href="#i-folder"/></svg><div class="li"><div class="ln">${esc(f.name)}</div><div class="ls">${Math.round(f.opacity*100)}% · ${L.filter(x=>x.folder===f.id).length} layer</div></div><button class="ib" data-fe="${f.id}"><svg><use href="#i-${f.visible?'eye':'eyeoff'}"/></svg></button><button class="ib" data-fs="${f.id}"><svg><use href="#i-dots"/></svg></button></div>`}
    lastF=l.folder;
    if(f&&!f.open&&i!==A)continue;
    const thumb=l.type==='adjust'?`<div class="lt" style="display:flex;align-items:center;justify-content:center;background:#2a2a32">${ICON_ADJ}</div>`:`<img class="lt" src="${l.thumb?l.thumb.toDataURL():''}" alt="">`;
    html+=`<div class="lrow ${i===A?'on':''} ${isClip(i)?'clip':''} ${f?'infold':''}" data-i="${i}" data-id="${l.id}">${thumb}
     <div class="li"><div class="ln">${esc(l.name)}${l.type==='vector'?'<span class="tag">VEK</span>':''}${l.type==='adjust'?'<span class="tag">ADJ</span>':''}${l.isRef?'<span class="tag">REF</span>':''}${l.alphaLock?'<span class="tag">α</span>':''}</div>
     <div class="ls">${Math.round(l.opacity*100)}% · ${BLENDS.find(b=>b[0]===l.blend)[1]}${isClip(i)?' · Klip':''}</div></div>
     <button class="ib" data-eye="${i}"><svg><use href="#i-${l.visible?'eye':'eyeoff'}"/></svg></button></div>`;
  }
  list.innerHTML=html;
  list.querySelectorAll('.lrow').forEach(r=>r.onclick=e=>{if(e.target.closest('[data-eye]'))return;const i=+r.dataset.i;if(i===A&&L[i].type==='adjust'){openAdjSheet(i);return}setActive(i)});
  list.querySelectorAll('[data-eye]').forEach(b=>b.onclick=()=>{const i=+b.dataset.eye;metaOp(i,{visible:!L[i].visible})});
  list.querySelectorAll('[data-fo]').forEach(b=>b.onclick=()=>toggleFolderOpen(b.dataset.fo));
  list.querySelectorAll('[data-fe]').forEach(b=>b.onclick=()=>toggleFolderVis(b.dataset.fe));
  list.querySelectorAll('[data-fs]').forEach(b=>b.onclick=()=>folderSettings(b.dataset.fs));
  const l=act();
  $('#layerCtl').innerHTML=`
   <div class="row"><label>Opasitas</label><input type="range" min="0" max="100" value="${Math.round(l.opacity*100)}" id="lOp"><span class="val" id="lOpV">${Math.round(l.opacity*100)}%</span></div>
   ${l.type==='adjust'?'':`<div class="row"><label>Blend</label><select id="lBl" style="flex:1">${BLENDS.map(b=>`<option value="${b[0]}">${b[1]}</option>`).join('')}</select></div>`}
   <div class="toggles">
     ${l.type==='adjust'?'<button class="chip on" id="lAdj">Atur adjustment</button>':`<button class="chip ${l.alphaLock?'on':''}" id="lAl">Kunci alfa</button>
     <button class="chip ${l.clip?'on':''}" id="lCl">Clipping</button>
     <button class="chip ${l.isRef?'on':''}" id="lRf">Layer referensi</button>`}
     <button class="chip" id="lFd">Folder…</button>
   </div>
   <div class="lacts">
     <button id="lAdd"><svg><use href="#i-plus"/></svg>Tambah</button>
     <button id="lDup"><svg><use href="#i-copy"/></svg>Duplikat</button>
     <button id="lUp"><svg><use href="#i-up"/></svg>Naik</button>
     <button id="lDn"><svg><use href="#i-down"/></svg>Turun</button>
     <button id="lMg"><svg><use href="#i-merge"/></svg>Gabung</button>
     <button id="lImg"><svg><use href="#i-img"/></svg>Impor</button>
     <button id="lFc"><svg><use href="#i-stack"/></svg>Dari kanvas</button>
     <button id="lRn"><svg><use href="#i-edit"/></svg>Nama</button>
     <button id="lCr"><svg><use href="#i-clear"/></svg>Kosongkan</button>
     <button id="lDel"><svg><use href="#i-trash"/></svg>Hapus</button>
   </div>
   <p class="muted">${L.length} layer · ukuran ${D.w}×${D.h}${l.type==='vector'?' · Layer vektor: penghapus menghapus per garis, transform tetap tajam':''}</p>`;
  if($('#lBl'))$('#lBl').value=l.blend;
  const op=$('#lOp');let op0=l.opacity;
  op.oninput=e=>{l.opacity=e.target.value/100;$('#lOpV').textContent=e.target.value+'%';if(A>=R.gs&&A<=R.ge){if(A!==R.gs)updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender()}};
  op.onchange=e=>{const nv=l.opacity;l.opacity=op0;metaOp(A,{opacity:nv});op0=nv};
  if($('#lBl'))$('#lBl').onchange=e=>metaOp(A,{blend:e.target.value});
  if($('#lAdj'))$('#lAdj').onclick=()=>openAdjSheet(A);
  if($('#lAl'))$('#lAl').onclick=()=>metaOp(A,{alphaLock:!l.alphaLock});
  if($('#lCl'))$('#lCl').onclick=()=>{if(A===0){toast('Layer paling bawah tidak bisa di-clip');return}metaOp(A,{clip:!l.clip},true)};
  if($('#lRf'))$('#lRf').onclick=()=>{const on=!l.isRef;L.forEach((x,i)=>{if(i!==A&&x.isRef)x.isRef=false});metaOp(A,{isRef:on});if(on)toast('Layer ini jadi acuan ember cat (pilih "Layer referensi")')};
  $('#lFd').onclick=moveToFolder;
  $('#lAdd').onclick=addLayerMenu;$('#lDup').onclick=dupLayer;$('#lUp').onclick=()=>moveLayer(1);$('#lDn').onclick=()=>moveLayer(-1);
  $('#lMg').onclick=mergeDown;$('#lImg').onclick=()=>$('#fileImg').click();$('#lFc').onclick=layerFromCanvas;
  $('#lRn').onclick=async()=>{const n=await promptBox('Nama layer',l.name);if(n!=null&&n.trim())metaOp(A,{name:n.trim().slice(0,40)})};
  $('#lCr').onclick=async()=>{if(await confirmBox('Kosongkan isi layer ini?','Kosongkan'))clearLayer()};
  $('#lDel').onclick=deleteLayer;
}
