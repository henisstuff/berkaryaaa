'use strict';
/* ===================== Manekin 3D (tanpa library) ===================== */
const MQ_JOINTS=[ // nama, induk, label
 ['pelvis',null,'Pinggul'],['spine','pelvis','Perut'],['chest','spine','Dada'],['neck','chest','Leher'],['head','neck','Kepala'],
 ['shL','chest','Bahu kiri'],['elL','shL','Siku kiri'],['hdL','elL','Tangan kiri'],
 ['shR','chest','Bahu kanan'],['elR','shR','Siku kanan'],['hdR','elR','Tangan kanan'],
 ['hipL','pelvis','Paha kiri'],['knL','hipL','Lutut kiri'],['ftL','knL','Kaki kiri'],
 ['hipR','pelvis','Paha kanan'],['knR','hipR','Lutut kanan'],['ftR','knR','Kaki kanan'],
];
const MQ_LABEL=Object.fromEntries(MQ_JOINTS.map(j=>[j[0],j[2]]));
function mqBody(type){
  const B={head:.58,neckL:.35,torso:1,sh:.95,arm:1.4,fore:1.25,hip:.5,thigh:1.9,shin:1.85,rT:.78,rC:.92,rP:.8,rA:.28,rF:.24,rL:.42,rS:.32};
  if(type==='f'){Object.assign(B,{sh:.78,hip:.55,rC:.8,rP:.88,rA:.23,rF:.2,rL:.42,rS:.29,arm:1.3,fore:1.15,thigh:1.8,shin:1.75})}
  if(type==='c'){Object.assign(B,{head:1.15,neckL:.18,torso:.62,sh:.7,arm:.8,fore:.7,hip:.42,thigh:.95,shin:.85,rT:.62,rC:.72,rP:.66,rA:.26,rF:.24,rL:.36,rS:.3})}
  const off={pelvis:[0,0,0],spine:[0,B.torso,0],chest:[0,B.torso*1.1,0],neck:[0,B.torso*.9,0],head:[0,B.neckL,0],
    shL:[B.sh,B.torso*.7,0],elL:[0,-B.arm,0],hdL:[0,-B.fore,0],shR:[-B.sh,B.torso*.7,0],elR:[0,-B.arm,0],hdR:[0,-B.fore,0],
    hipL:[B.hip,-.1,0],knL:[0,-B.thigh,0],ftL:[0,-B.shin,0],hipR:[-B.hip,-.1,0],knR:[0,-B.thigh,0],ftR:[0,-B.shin,0]};
  return{B,off};
}
const MQ_POSES={
 'Berdiri':{shL:[0,0,8],shR:[0,0,-8]},
 'Berjalan':{spine:[0,6,0],hipL:[25,0,0],knL:[-10,0,0],hipR:[-20,0,0],knR:[-28,0,0],shL:[-22,0,6],elL:[15,0,0],shR:[22,0,-6],elR:[18,0,0]},
 'Berlari':{spine:[-12,0,0],hipL:[60,0,0],knL:[-45,0,0],hipR:[-35,0,0],knR:[-75,0,0],shL:[-45,0,10],elL:[85,0,0],shR:[50,0,-10],elR:[85,0,0]},
 'Aksi':{pelvis:[0,25,0],chest:[0,-25,0],hipL:[30,0,12],knL:[-38,0,0],hipR:[-15,0,-12],knR:[-22,0,0],shL:[70,0,25],elL:[95,0,0],shR:[40,0,-30],elR:[115,0,0],head:[0,-15,0]},
 'Duduk':{hipL:[90,0,6],knL:[-90,0,0],hipR:[90,0,-6],knR:[-90,0,0],shL:[20,0,8],elL:[40,0,0],shR:[20,0,-8],elR:[40,0,0]},
 'Melambai':{shL:[0,0,10],shR:[0,0,-150],elR:[0,0,-35],head:[0,-10,5],pelvis:[0,0,0]},
};
const mI=()=>[1,0,0,0,1,0,0,0,1];
function mMul(a,b){const r=new Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)r[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j];return r}
function mT(a){return[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]]}
function mV(m,v){return[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]]}
function rX(d){const a=d*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,c,-s,0,s,c]}
function rY(d){const a=d*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[c,0,s,0,1,0,-s,0,c]}
function rZ(d){const a=d*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[c,-s,0,s,c,0,0,0,1]}
function rAxis(ax,d){const a=d*Math.PI/180,c=Math.cos(a),s=Math.sin(a),t=1-c;let [x,y,z]=ax;const n=Math.hypot(x,y,z)||1;x/=n;y/=n;z/=n;return[t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c]}
function euler([x,y,z]){return mMul(rZ(z),mMul(rY(y),rX(x)))}
let MQ=null;
function mqState(){return ST.mq||(ST.mq={type:'m',pose:'Berdiri',rot:null,yaw:-25,pitch:8,zoom:1})}
function mqSetPose(name){const st=mqState();st.pose=name;const P=MQ_POSES[name]||{};st.rot={};for(const [j] of MQ_JOINTS)st.rot[j]=euler(P[j]||[0,0,0]);saveST()}
function mqSolve(){
  const st=mqState();if(!st.rot)mqSetPose(st.pose);const {off}=mqBody(st.type);
  const W={},P={};
  for(const [j,p] of MQ_JOINTS){const L=st.rot[j]||mI();if(!p){W[j]=L;P[j]=[0,0,0]}else{W[j]=mMul(W[p],L);const o=mV(W[p],off[j]);P[j]=[P[p][0]+o[0],P[p][1]+o[1],P[p][2]+o[2]]}}
  // titik ujung tambahan
  const tip=(j,v)=>{const o=mV(W[j],v);return[P[j][0]+o[0],P[j][1]+o[1],P[j][2]+o[2]]};
  const {B}=mqBody(st.type);
  P.headC=tip('head',[0,B.head*.85,0]);P.handL=tip('hdL',[0,-.22,0]);P.handR=tip('hdR',[0,-.22,0]);P.toeL=tip('ftL',[0,-.12,.55]);P.toeR=tip('ftR',[0,-.12,.55]);
  P.chestC=tip('chest',[0,B.torso*.35,0]);
  return{W,P,B};
}
function mqCam(){const st=mqState();return mMul(rX(st.pitch),rY(st.yaw))}
function mqPrims(sol){
  const {P,B}=sol;const st=mqState();
  const cap=(a,b,r,j)=>({k:'c',a:P[a],b:P[b],r,j});const sph=(a,r,j,sq)=>({k:'s',a:P[a],r,j,sq});
  return[cap('pelvis','spine',B.rT,'spine'),cap('spine','chest',B.rT*.95,'spine'),sph('chestC',B.rC,'chest',[1.05,.85]),sph('pelvis',B.rP,'pelvis',[1.1,.75]),
    cap('chest','neck',B.rA*.9,'neck'),cap('neck','head',B.rA*.8,'neck'),sph('headC',B.head,'head',[.9,1.05]),
    sph('shL',B.rA*1.25,'shL'),cap('shL','elL',B.rA,'shL'),sph('elL',B.rF*1.05,'elL'),cap('elL','hdL',B.rF,'elL'),sph('handL',B.rF*1.05,'hdL',[1,1.2]),
    sph('shR',B.rA*1.25,'shR'),cap('shR','elR',B.rA,'shR'),sph('elR',B.rF*1.05,'elR'),cap('elR','hdR',B.rF,'elR'),sph('handR',B.rF*1.05,'hdR',[1,1.2]),
    sph('hipL',B.rL*1.05,'hipL'),cap('hipL','knL',B.rL,'hipL'),sph('knL',B.rS*1.08,'knL'),cap('knL','ftL',B.rS,'knL'),cap('ftL','toeL',B.rS*.7,'ftL'),
    sph('hipR',B.rL*1.05,'hipR'),cap('hipR','knR',B.rL,'hipR'),sph('knR',B.rS*1.08,'knR'),cap('knR','ftR',B.rS,'knR'),cap('ftR','toeR',B.rS*.7,'ftR')];
}
function mqProject(sol,W,H,fit){
  const st=mqState();const C=mqCam();const camD=14;
  const pr={};for(const k in sol.P){const v=mV(C,[sol.P[k][0],sol.P[k][1]-.3,sol.P[k][2]]);const f=camD/(camD+v[2]);pr[k]={x:v[0]*f,y:-v[1]*f,z:v[2],f}}
  let s,cx=W/2,cy=H/2;
  if(fit){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const k in pr){x0=Math.min(x0,pr[k].x-.7);x1=Math.max(x1,pr[k].x+.7);y0=Math.min(y0,pr[k].y-.9);y1=Math.max(y1,pr[k].y+.7)}s=Math.min(W*.8/(x1-x0),H*.85/(y1-y0));cx=W/2-(x0+x1)/2*s;cy=H/2-(y0+y1)/2*s}
  else{s=Math.min(W,H)/11*st.zoom}
  for(const k in pr){pr[k].sx=cx+pr[k].x*s;pr[k].sy=cy+pr[k].y*s}
  return{pr,s};
}
function mqDraw(ctx,W,H,opt={}){
  const sol=mqSolve();const {pr,s}=mqProject(sol,W,H,opt.fit);const prims=mqPrims(sol);
  const keyOf=p=>Object.keys(sol.P).find(k=>sol.P[k]===p);
  const items=prims.map(p=>{const a=pr[keyOf(p.a)],b=p.b?pr[keyOf(p.b)]:null;return{...p,A:a,Bp:b,z:b?(a.z+b.z)/2:a.z}}).sort((u,v)=>v.z-u.z);
  const base=opt.color||'#d9c3a5',dark=opt.line||'#5b4a3a';
  for(const it of items){
    const sel=opt.sel&&it.j===opt.sel;const fill=sel?'#7cc0ff':base;const r=it.r*s*it.A.f;
    if(it.k==='c'){const b=it.Bp;const rb=it.r*s*b.f;
      ctx.lineCap='round';ctx.strokeStyle=dark;ctx.lineWidth=(r+rb)+3;ctx.beginPath();ctx.moveTo(it.A.sx,it.A.sy);ctx.lineTo(b.sx,b.sy);ctx.stroke();
      ctx.strokeStyle=fill;ctx.lineWidth=(r+rb)-1;ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=Math.max(1,(r+rb)*.22);const dx=b.sx-it.A.sx,dy=b.sy-it.A.sy,L0=Math.hypot(dx,dy)||1;const ox=-dy/L0*(r+rb)*.2,oy=dx/L0*(r+rb)*.2;ctx.beginPath();ctx.moveTo(it.A.sx+ox,it.A.sy+oy);ctx.lineTo(b.sx+ox,b.sy+oy);ctx.stroke()}
    else{const [kx,ky]=it.sq||[1,1];ctx.save();ctx.translate(it.A.sx,it.A.sy);ctx.scale(kx,ky);
      ctx.fillStyle=dark;ctx.beginPath();ctx.arc(0,0,r+1.5,0,7);ctx.fill();
      const g=ctx.createRadialGradient(-r*.35,-r*.35,r*.1,0,0,r);g.addColorStop(0,sel?'#bfe0ff':'#f3e6d4');g.addColorStop(1,fill);ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r-.5,0,7);ctx.fill();ctx.restore()}
  }
  if(opt.joints){for(const [j] of MQ_JOINTS){const p=pr[j];ctx.fillStyle=j===opt.sel?'#0088ff':'rgba(0,136,255,.45)';ctx.beginPath();ctx.arc(p.sx,p.sy,j===opt.sel?8:5,0,7);ctx.fill()}}
  return pr;
}
function openMannequin(){
  if(!D)return;mqState();if(!ST.mq.rot)mqSetPose(ST.mq.pose);
  const el=document.createElement('div');el.id='mq';
  const chip=(g,v,l,cur)=>`<button class="chip ${cur===v?'on':''}" data-${g}="${v}">${l}</button>`;
  el.innerHTML=`<div class="mqtop"><button class="ib" id="mqX"><svg><use href="#i-back"/></svg></button><b style="flex:1">Manekin 3D</b><button class="btn pri" id="mqPut">Pasang ke kanvas</button></div>
   <canvas id="mqC"></canvas>
   <div class="mqbot">
    <div class="chips hscroll" id="mqT"></div>
    <div class="chips hscroll" id="mqP"></div>
    <div id="mqJ" class="muted" style="margin:6px 0">Geser area kosong untuk memutar kamera. Sentuh titik sendi lalu geser untuk menekuk.</div>
    <div id="mqS"></div>
    <div class="row"><label>Zoom</label><input type="range" min="40" max="250" value="${Math.round(ST.mq.zoom*100)}" id="mqZ"></div>
   </div>`;
  document.body.appendChild(el);
  const cv=$('#mqC'),x=cv.getContext('2d');let sel=null,drag=null,pr=null;
  const fit=()=>{const r=cv.getBoundingClientRect();cv.width=r.width*DPR;cv.height=r.height*DPR;draw()};
  const draw=()=>{x.setTransform(1,0,0,1,0,0);x.fillStyle='#24242b';x.fillRect(0,0,cv.width,cv.height);
    x.strokeStyle='#33333c';x.lineWidth=1;for(let i=0;i<cv.width;i+=40*DPR){x.beginPath();x.moveTo(i,0);x.lineTo(i,cv.height);x.stroke()}for(let i=0;i<cv.height;i+=40*DPR){x.beginPath();x.moveTo(0,i);x.lineTo(cv.width,i);x.stroke()}
    pr=mqDraw(x,cv.width,cv.height,{sel,joints:true})};
  const chips=()=>{const st=ST.mq;$('#mqT').innerHTML=chip('ty','m','Pria',st.type)+chip('ty','f','Wanita',st.type)+chip('ty','c','Chibi',st.type);
    $('#mqP').innerHTML=Object.keys(MQ_POSES).map(n=>chip('po',n,n,st.pose)).join('');
    el.querySelectorAll('[data-ty]').forEach(b=>b.onclick=()=>{ST.mq.type=b.dataset.ty;saveST();chips();draw()});
    el.querySelectorAll('[data-po]').forEach(b=>b.onclick=()=>{mqSetPose(b.dataset.po);chips();draw()})};
  const sliders=()=>{const S=$('#mqS');if(!sel){S.innerHTML='';$('#mqJ').textContent='Geser area kosong untuk memutar kamera. Sentuh titik sendi lalu geser untuk menekuk.';return}
    $('#mqJ').textContent='Sendi: '+MQ_LABEL[sel]+' (geser di kanvas atau pakai slider)';
    const base=ST.mq.rot[sel].slice();
    S.innerHTML=['Tekuk depan/belakang','Putar','Tekuk samping'].map((n,i)=>`<div class="row"><label>${n}</label><input type="range" min="-180" max="180" value="0" data-ax="${i}"></div>`).join('')+'<button class="chip" id="mqRJ">Reset sendi ini</button>';
    const vals=[0,0,0];S.querySelectorAll('[data-ax]').forEach(inp=>inp.oninput=()=>{vals[+inp.dataset.ax]=+inp.value;ST.mq.rot[sel]=mMul(base,euler(vals));draw()});
    S.querySelectorAll('[data-ax]').forEach(inp=>inp.onchange=()=>saveST());
    $('#mqRJ').onclick=()=>{ST.mq.rot[sel]=euler((MQ_POSES[ST.mq.pose]||{})[sel]||[0,0,0]);saveST();sliders();draw()}};
  const toCv=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*DPR,(e.clientY-r.top)*DPR]};
  cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);const [px,py]=toCv(e);let best=null,bd=30*DPR;for(const [j] of MQ_JOINTS){const p=pr[j];const d=Math.hypot(p.sx-px,p.sy-py);if(d<bd){bd=d;best=j}}
    if(best){sel=best;sliders();const parentJ=MQ_JOINTS.find(q=>q[0]===best)[1];drag={mode:'joint',j:best,piv:pr[best],last:[px,py],parent:parentJ}}else drag={mode:'cam',last:[px,py]};draw()};
  cv.onpointermove=e=>{if(!drag)return;const [px,py]=toCv(e);const st=ST.mq;
    if(drag.mode==='cam'){st.yaw+=(px-drag.last[0])/DPR*.5;st.pitch=clamp(st.pitch+(py-drag.last[1])/DPR*.4,-80,80)}
    else{const pv=drag.piv;const a0=Math.atan2(drag.last[1]-pv.sy,drag.last[0]-pv.sx),a1=Math.atan2(py-pv.sy,px-pv.sx);let d=(a1-a0)*180/Math.PI;if(d>180)d-=360;if(d<-180)d+=360;
      const sol=mqSolve();const C=mqCam();const fwd=mV(mT(C),[0,0,1]);const Wp=drag.parent?sol.W[drag.parent]:mI();
      const Rw=rAxis(fwd,d);st.rot[drag.j]=mMul(mMul(mT(Wp),mMul(Rw,Wp)),st.rot[drag.j])}
    drag.last=[px,py];draw()};
  cv.onpointerup=()=>{drag=null;saveST()};
  cv.onwheel=e=>{e.preventDefault();ST.mq.zoom=clamp(ST.mq.zoom*Math.exp(-e.deltaY*.001),.4,2.5);$('#mqZ').value=Math.round(ST.mq.zoom*100);draw()};
  $('#mqZ').oninput=e=>{ST.mq.zoom=e.target.value/100;draw()};
  $('#mqX').onclick=()=>{el.remove();saveST()};
  $('#mqPut').onclick=async()=>{el.remove();await mqStamp()};
  chips();requestAnimationFrame(fit);addEventListener('resize',fit,{once:true});
}
async function mqStamp(){
  await structOp(async()=>{
    const c=newCanvas(D.w,D.h);mqDraw(c.getContext('2d'),D.w,D.h,{fit:true,color:'#d4c0a8',line:'#3a3028'});
    const l=mkLayer('Manekin');l.opacity=.55;l.folder=folderOfNew();await encodeLayer(l,c);makeThumb(l,c);freeCanvas(c);L.splice(A+1,0,l);A=A+1;
  });
  toast('Manekin dipasang di layer baru (55%). Buat layer baru di atasnya untuk menggambar.',3500);
}
