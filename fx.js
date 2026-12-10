'use strict';
/* ===================== Filter FX ===================== */
const FX_WORKER_SRC=`
const cl=v=>v<0?0:v>255?255:v;
function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,s=0;const l=(mx+mn)/2;if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6}return[h,s,l]}
function hue2(p,q,t){if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p}
function hsl2rgb(h,s,l){if(!s)return[l*255,l*255,l*255];const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;return[hue2(p,q,h+1/3)*255,hue2(p,q,h)*255,hue2(p,q,h-1/3)*255]}
function lum(d,i){return d[i]*.299+d[i+1]*.587+d[i+2]*.114}
const K={
 hsl(d,w,h,P){const dh=P.h/360,ds=P.s/100,dl=P.l/100;for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;let [H,S,Lg]=rgb2hsl(d[i],d[i+1],d[i+2]);H=(H+dh+1)%1;S=Math.max(0,Math.min(1,ds>0?S+(1-S)*ds:S*(1+ds)));Lg=Math.max(0,Math.min(1,dl>0?Lg+(1-Lg)*dl:Lg*(1+dl)));const c=hsl2rgb(H,S,Lg);d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2]}},
 lut(d,w,h,P){const L=P.lut;for(let i=0;i<d.length;i+=4){d[i]=L[d[i]];d[i+1]=L[d[i+1]];d[i+2]=L[d[i+2]]}},
 gmap(d,w,h,P){const L=P.map,k=P.k;for(let i=0;i<d.length;i+=4){const v=Math.round(lum(d,i))*3;d[i]=d[i]+(L[v]-d[i])*k;d[i+1]=d[i+1]+(L[v+1]-d[i+1])*k;d[i+2]=d[i+2]+(L[v+2]-d[i+2])*k}},
 gray(d){for(let i=0;i<d.length;i+=4){const v=lum(d,i);d[i]=d[i+1]=d[i+2]=v}},
 removebg(d,w,h,P){const [br,bg,bb]=P.c,t=P.t*2.55,s=Math.max(1,P.soft*2.55);for(let i=0;i<d.length;i+=4){const df=Math.max(Math.abs(d[i]-br),Math.abs(d[i+1]-bg),Math.abs(d[i+2]-bb));if(df<=t)d[i+3]=0;else if(df<t+s)d[i+3]=d[i+3]*(df-t)/s}},
 lineart(d,w,h,P){const th=P.t*2.55,c=P.c;for(let i=0;i<d.length;i+=4){const v=d[i+3]?lum(d,i):255;let a=v>=th?0:Math.min(1,(th-v)/Math.max(1,P.soft*2.55));d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=a*255*(d[i+3]/255)}},
 edges(d,w,h,P){const s=new Float32Array(w*h);for(let i=0,j=0;j<s.length;i+=4,j++)s[j]=lum(d,i)*d[i+3]/255;const o=new Uint8ClampedArray(d.length);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const k=y*w+x;const gx=-s[k-w-1]-2*s[k-1]-s[k+w-1]+s[k-w+1]+2*s[k+1]+s[k+w+1];const gy=-s[k-w-1]-2*s[k-w]-s[k-w+1]+s[k+w-1]+2*s[k+w]+s[k+w+1];const m=Math.min(255,Math.hypot(gx,gy)*P.k);const q=k*4;if(P.inv){o[q]=o[q+1]=o[q+2]=255-m;o[q+3]=255}else{o[q]=o[q+1]=o[q+2]=0;o[q+3]=m}}d.set(o)},
 emboss(d,w,h,P){const o=new Uint8ClampedArray(d);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const q=(y*w+x)*4,a=q-(w+1)*4,b=q+(w+1)*4;for(let c=0;c<3;c++)o[q+c]=cl(128+(d[b+c]-d[a+c])*P.k)}d.set(o)},
 frost(d,w,h,P){const o=new Uint8ClampedArray(d.length);const r=Math.max(1,P.r|0);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const sx=Math.min(w-1,Math.max(0,x+((Math.random()*2-1)*r|0))),sy=Math.min(h-1,Math.max(0,y+((Math.random()*2-1)*r|0)));const q=(y*w+x)*4,s=(sy*w+sx)*4;o[q]=d[s];o[q+1]=d[s+1];o[q+2]=d[s+2];o[q+3]=d[s+3]}d.set(o)},
 noise(d,w,h,P){const a=P.a*2.55;for(let i=0;i<d.length;i+=4){if(!d[i+3]&&!P.all)continue;if(P.mono){const n=(Math.random()*2-1)*a;d[i]=cl(d[i]+n);d[i+1]=cl(d[i+1]+n);d[i+2]=cl(d[i+2]+n)}else{d[i]=cl(d[i]+(Math.random()*2-1)*a);d[i+1]=cl(d[i+1]+(Math.random()*2-1)*a);d[i+2]=cl(d[i+2]+(Math.random()*2-1)*a)}if(P.all&&!d[i+3])d[i+3]=Math.min(255,Math.abs(Math.random()*a))}},
 chroma(d,w,h,P){const o=new Uint8ClampedArray(d);const s=Math.round(P.s);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const q=(y*w+x)*4;const xr=Math.min(w-1,Math.max(0,x-s)),xb=Math.min(w-1,Math.max(0,x+s));o[q]=d[(y*w+xr)*4];o[q+2]=d[(y*w+xb)*4+2];o[q+3]=Math.max(d[q+3],d[(y*w+xr)*4+3],d[(y*w+xb)*4+3])}d.set(o)},
 wave(d,w,h,P){const o=new Uint8ClampedArray(d.length);const A=P.a,Lw=Math.max(2,P.l);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const sx=Math.round(x+A*Math.sin(2*Math.PI*y/Lw)),sy=Math.round(y+A*Math.sin(2*Math.PI*x/Lw));if(sx<0||sy<0||sx>=w||sy>=h)continue;const q=(y*w+x)*4,s=(sy*w+sx)*4;o[q]=d[s];o[q+1]=d[s+1];o[q+2]=d[s+2];o[q+3]=d[s+3]}d.set(o)},
 kuwahara(d,w,h,P){const r=Math.max(1,P.r|0);const o=new Uint8ClampedArray(d.length);const SH=192;
  for(let ys=0;ys<h;ys+=SH){const y0s=Math.max(0,ys-r),y1s=Math.min(h,ys+SH+r),hh=y1s-y0s;const W1=w+1,N=W1*(hh+1);
   const S=[new Float64Array(N),new Float64Array(N),new Float64Array(N),new Float64Array(N)],Q=new Float64Array(N),Ls=new Float64Array(N);
   for(let y=0;y<hh;y++){let a0=0,a1=0,a2=0,a3=0,aq=0,al=0;for(let x=0;x<w;x++){const i=((y+y0s)*w+x)*4;const Lm=lum(d,i);a0+=d[i];a1+=d[i+1];a2+=d[i+2];a3+=d[i+3];aq+=Lm*Lm;al+=Lm;const k=(y+1)*W1+x+1,u=y*W1+x+1;S[0][k]=S[0][u]+a0;S[1][k]=S[1][u]+a1;S[2][k]=S[2][u]+a2;S[3][k]=S[3][u]+a3;Q[k]=Q[u]+aq;Ls[k]=Ls[u]+al}}
   const box=(A,x0,y0,x1,y1)=>A[y1*W1+x1]-A[y0*W1+x1]-A[y1*W1+x0]+A[y0*W1+x0];
   for(let y=ys;y<Math.min(h,ys+SH);y++){const ly=y-y0s;for(let x=0;x<w;x++){let best=1e18,bi=null;for(const [ax,ay] of[[x-r,ly-r],[x,ly-r],[x-r,ly],[x,ly]]){const x0=Math.max(0,ax),yy0=Math.max(0,ay),x1=Math.min(w,ax+r+1),yy1=Math.min(hh,ay+r+1);const n=(x1-x0)*(yy1-yy0);if(n<=0)continue;const m=box(Ls,x0,yy0,x1,yy1)/n;const v=box(Q,x0,yy0,x1,yy1)/n-m*m;if(v<best){best=v;bi=[x0,yy0,x1,yy1,n]}}
    const q=(y*w+x)*4;const [x0,yy0,x1,yy1,n]=bi;for(let c=0;c<4;c++)o[q+c]=box(S[c],x0,yy0,x1,yy1)/n}}}
  d.set(o)},
 clouds(d,w,h,P){const sc=Math.max(4,P.s);const c=P.c;const g=(n)=>{let x=Math.sin(n*127.1+P.seed*311.7)*43758.5453;return x-Math.floor(x)};const vn=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;const r=(a,b)=>g(a*57+b*131);const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);return(r(xi,yi)*(1-u)+r(xi+1,yi)*u)*(1-v)+(r(xi,yi+1)*(1-u)+r(xi+1,yi+1)*u)*v};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let f=0,a=.5,s=1/sc;for(let o=0;o<5;o++){f+=a*vn(x*s,y*s);a*=.5;s*=2}const q=(y*w+x)*4;d[q]=c[0];d[q+1]=c[1];d[q+2]=c[2];d[q+3]=Math.min(255,Math.max(0,(f-.25)*1.8*255))}},
};
onmessage=e=>{const {id,k,data,w,h,P}=e.data;try{K[k](data,w,h,P);postMessage({id,data},[data.buffer])}catch(err){postMessage({id,err:String(err)})}};
`;
let fxWorker=null,fxSeq=0;const fxPending={};
function fxW(){if(!fxWorker){fxWorker=new Worker(URL.createObjectURL(new Blob([FX_WORKER_SRC],{type:'text/javascript'})));fxWorker.onmessage=e=>{const p=fxPending[e.data.id];delete fxPending[e.data.id];if(!p)return;e.data.err?p.rej(new Error(e.data.err)):p.res(e.data.data)}}return fxWorker}
function runKernel(k,canvas,P){
  const w=canvas.width,h=canvas.height;const x=canvas.getContext('2d',{willReadFrequently:true});const img=x.getImageData(0,0,w,h);
  return new Promise((res,rej)=>{const id=++fxSeq;fxPending[id]={res,rej};fxW().postMessage({id,k,data:img.data,w,h,P},[img.data.buffer])}).then(data=>{x.putImageData(new ImageData(data,w,h),0,0);return canvas});
}
function gcanvas(src){const c=newCanvas(src.width,src.height);c.getContext('2d').drawImage(src,0,0);return c}
function viaFilter(src,f){const c=newCanvas(src.width,src.height),x=c.getContext('2d');x.filter=f;x.drawImage(src,0,0);return c}
function curveLut(pts){const P=[...pts].sort((a,b)=>a[0]-b[0]);const L=new Uint8ClampedArray(256);for(let i=0;i<256;i++){const t=i/255;let k=0;while(k<P.length-2&&P[k+1][0]<t)k++;const a=P[k],b=P[k+1]||a;const u=b[0]>a[0]?(t-a[0])/(b[0]-a[0]):0;const s=u*u*(3-2*u);L[i]=Math.round((a[1]+(b[1]-a[1])*(s*.5+u*.5))*255)}return L}
const GMAPS={Sunset:['#2b0f54','#ab1f65','#ff4f69','#ff8142','#ffda45'],Cyberpunk:['#0d0221','#541388','#d90368','#2de2e6','#f6f740'],Sepia:['#2b1d0e','#704214','#c19a6b','#f4e1c1'],Ocean:['#03045e','#0077b6','#00b4d8','#90e0ef','#caf0f8'],Thermal:['#000004','#3b0f70','#8c2981','#de4968','#fe9f6d','#fcfdbf'],Manga:['#000000','#000000','#7a7a7a','#ffffff','#ffffff']};
function gmapTable(name){const st=GMAPS[name].map(hexToRgb);const T=new Uint8ClampedArray(768);for(let i=0;i<256;i++){const t=i/255*(st.length-1);const k=Math.min(st.length-2,Math.floor(t)),u=t-k;for(let c=0;c<3;c++)T[i*3+c]=st[k][c]+(st[k+1][c]-st[k][c])*u}return T}
function avgDraws(src,n,fn){const c=newCanvas(src.width,src.height),x=c.getContext('2d');x.globalCompositeOperation='lighter';x.globalAlpha=1/n;for(let i=0;i<n;i++){x.save();fn(x,i,n);x.drawImage(src,0,0);x.restore()}return c}
const cur3=()=>ST.color.slice();
const FX=[
 // Sesuaikan warna
 {id:'bc',cat:'Warna',name:'Kecerahan & Kontras',ps:[['b','Kecerahan',-100,100,0],['c','Kontras',-100,100,0]],run:(s,P)=>viaFilter(s,`brightness(${1+P.b/100}) contrast(${1+P.c/100})`)},
 {id:'hsl',cat:'Warna',name:'Hue / Saturasi / Lightness',ps:[['h','Hue',-180,180,0],['s','Saturasi',-100,100,0],['l','Lightness',-100,100,0]],run:(s,P)=>runKernel('hsl',gcanvas(s),P)},
 {id:'gmap',cat:'Warna',name:'Gradation Map',ps:[['p','Palet',0,5,0,Object.keys(GMAPS)],['k','Kekuatan',0,100,100]],run:(s,P)=>runKernel('gmap',gcanvas(s),{map:gmapTable(Object.keys(GMAPS)[P.p]),k:P.k/100})},
 {id:'curve',cat:'Warna',name:'Tone Curve',ps:[['curve','Kurva',0,0,0,'curve']],run:(s,P)=>runKernel('lut',gcanvas(s),{lut:curveLut(P.curve)})},
 {id:'levels',cat:'Warna',name:'Levels',ps:[['lo','Hitam',0,254,0],['hi','Putih',1,255,255],['g','Gamma',10,300,100]],run:(s,P)=>{const L=new Uint8ClampedArray(256);for(let i=0;i<256;i++){const t=clamp((i-P.lo)/Math.max(1,P.hi-P.lo),0,1);L[i]=Math.pow(t,100/P.g)*255}return runKernel('lut',gcanvas(s),{lut:L})}},
 {id:'gray',cat:'Warna',name:'Grayscale',ps:[],run:s=>runKernel('gray',gcanvas(s),{})},
 {id:'invert',cat:'Warna',name:'Invert Warna',ps:[],run:s=>viaFilter(s,'invert(1)')},
 {id:'poster',cat:'Warna',name:'Posterize',ps:[['n','Tingkat',2,16,4]],run:(s,P)=>{const L=new Uint8ClampedArray(256),n=P.n;for(let i=0;i<256;i++)L[i]=Math.round(Math.round(i/255*(n-1))/(n-1)*255);return runKernel('lut',gcanvas(s),{lut:L})}},
 {id:'sepia',cat:'Warna',name:'Sepia',ps:[['k','Kekuatan',0,100,100]],run:(s,P)=>viaFilter(s,`sepia(${P.k/100})`)},
 // Blur & cahaya
 {id:'gblur',cat:'Blur & Cahaya',name:'Gaussian Blur',ps:[['r','Radius',0,80,6,'px']],run:(s,P,k)=>viaFilter(s,`blur(${P.r*k}px)`)},
 {id:'zblur',cat:'Blur & Cahaya',name:'Zooming Blur',ps:[['a','Kekuatan',1,60,20],['x','Pusat X',0,100,50],['y','Pusat Y',0,100,50]],run:(s,P)=>{const cx=s.width*P.x/100,cy=s.height*P.y/100;return avgDraws(s,16,(x,i,n)=>{const z=1+P.a/100*i/n;x.translate(cx,cy);x.scale(z,z);x.translate(-cx,-cy)})}},
 {id:'mblur',cat:'Blur & Cahaya',name:'Moving Blur',ps:[['d','Jarak',1,200,30,'px'],['a','Sudut',0,180,0]],run:(s,P,k)=>{const d=P.d*k,a=P.a*Math.PI/180;return avgDraws(s,18,(x,i,n)=>{const t=(i/(n-1)-.5)*d;x.translate(Math.cos(a)*t,Math.sin(a)*t)})}},
 {id:'sblur',cat:'Blur & Cahaya',name:'Spin Blur',ps:[['a','Sudut',1,45,10],['x','Pusat X',0,100,50],['y','Pusat Y',0,100,50]],run:(s,P)=>{const cx=s.width*P.x/100,cy=s.height*P.y/100;return avgDraws(s,18,(x,i,n)=>{x.translate(cx,cy);x.rotate((i/(n-1)-.5)*P.a*Math.PI/180);x.translate(-cx,-cy)})}},
 {id:'glow',cat:'Blur & Cahaya',name:'Glow',ps:[['r','Radius',1,80,16,'px'],['k','Kekuatan',0,200,90]],run:(s,P,k)=>{const c=gcanvas(s),x=c.getContext('2d');x.globalCompositeOperation='lighter';x.globalAlpha=Math.min(1,P.k/100);x.filter=`blur(${P.r*k}px)`;x.drawImage(s,0,0);if(P.k>100){x.globalAlpha=(P.k-100)/100;x.drawImage(s,0,0)}return c}},
 {id:'shadow',cat:'Blur & Cahaya',name:'Drop Shadow',ps:[['dx','Geser X',-100,100,12,'px'],['dy','Geser Y',-100,100,12,'px'],['b','Blur',0,60,8,'px'],['o','Opasitas',0,100,60]],run:(s,P,k)=>{const c=newCanvas(s.width,s.height),x=c.getContext('2d');const [r,g,b]=cur3();x.filter=`drop-shadow(${P.dx*k}px ${P.dy*k}px ${P.b*k}px rgba(${r},${g},${b},${P.o/100}))`;x.drawImage(s,0,0);return c},note:'Warna bayangan = warna aktif'},
 // Artistik
 {id:'rmbg',cat:'Artistik & Garis',name:'Hapus Latar',ps:[['t','Toleransi',0,100,12],['soft','Kehalusan',0,50,8]],run:(s,P)=>{const x=s.getContext('2d',{willReadFrequently:true});const p=x.getImageData(1,1,1,1).data;return runKernel('removebg',gcanvas(s),{c:[p[0],p[1],p[2]],t:P.t,soft:P.soft})},note:'Warna latar diambil dari pojok kiri atas'},
 {id:'lineart',cat:'Artistik & Garis',name:'Ekstrak Lineart',ps:[['t','Ambang',10,100,75],['soft','Kehalusan',1,60,25]],run:(s,P)=>runKernel('lineart',gcanvas(s),{t:P.t,soft:P.soft,c:cur3()}),note:'Cocok untuk foto sketsa di kertas. Warna garis = warna aktif'},
 {id:'edges',cat:'Artistik & Garis',name:'Cari Tepi (Find Edges)',ps:[['k','Kekuatan',10,300,100],['inv','Latar putih',0,1,0,'bool']],run:(s,P)=>runKernel('edges',gcanvas(s),{k:P.k/100,inv:P.inv})},
 {id:'wcedge',cat:'Artistik & Garis',name:'Watercolor Edge',ps:[['r','Lebar',1,20,4,'px'],['k','Kekuatan',0,100,60]],run:async(s,P,k)=>{const c=viaFilter(s,`blur(${Math.max(.5,P.r*k*.3)}px)`);const e=await runKernel('edges',gcanvas(s),{k:P.k/60,inv:0});const x=c.getContext('2d');x.globalCompositeOperation='source-atop';x.globalAlpha=.8;x.filter=`blur(${Math.max(.5,P.r*k*.4)}px)`;x.drawImage(e,0,0);return c}},
 {id:'oil',cat:'Artistik & Garis',name:'Lukisan Minyak',ps:[['r','Kuas',1,12,4,'px']],run:(s,P,k)=>runKernel('kuwahara',gcanvas(s),{r:Math.max(1,Math.round(P.r*k))})},
 {id:'emboss',cat:'Artistik & Garis',name:'Relief (Emboss)',ps:[['k','Kekuatan',10,400,150]],run:(s,P)=>runKernel('emboss',gcanvas(s),{k:P.k/100})},
 {id:'frost',cat:'Artistik & Garis',name:'Kaca Buram',ps:[['r','Jumlah',1,30,6,'px']],run:(s,P,k)=>runKernel('frost',gcanvas(s),{r:Math.max(1,P.r*k)})},
 {id:'stroke',cat:'Artistik & Garis',name:'Garis Tepi (Stroke)',ps:[['w','Tebal',1,40,6,'px']],run:(s,P,k)=>{const w=Math.max(1,P.w*k);const c=newCanvas(s.width,s.height),x=c.getContext('2d');const t=newCanvas(s.width,s.height),tx=t.getContext('2d');for(let i=0;i<16;i++){const a=i*Math.PI/8;tx.drawImage(s,Math.cos(a)*w,Math.sin(a)*w)}tx.globalCompositeOperation='source-in';tx.fillStyle=rgbToHex(...cur3());tx.fillRect(0,0,t.width,t.height);x.drawImage(t,0,0);x.drawImage(s,0,0);freeCanvas(t);return c},note:'Warna garis = warna aktif'},
 // Gradasi & pola
 {id:'lgrad',cat:'Gradasi & Pola',name:'Gradasi Linear',ps:[['a','Sudut',0,360,90],['o','Opasitas',0,100,100],['clip','Hanya di gambar',0,1,0,'bool']],run:(s,P)=>{const c=gcanvas(s),x=c.getContext('2d');const w=c.width,h=c.height,a=P.a*Math.PI/180,R0=Math.hypot(w,h)/2;const g=x.createLinearGradient(w/2-Math.cos(a)*R0,h/2-Math.sin(a)*R0,w/2+Math.cos(a)*R0,h/2+Math.sin(a)*R0);const [r,gg,b]=cur3();g.addColorStop(0,`rgba(${r},${gg},${b},${P.o/100})`);g.addColorStop(1,`rgba(${r},${gg},${b},0)`);x.globalCompositeOperation=P.clip?'source-atop':'source-over';x.fillStyle=g;x.fillRect(0,0,w,h);return c},note:'Warna aktif → transparan'},
 {id:'rgrad',cat:'Gradasi & Pola',name:'Gradasi Melingkar',ps:[['r','Radius',5,150,60],['x','Pusat X',0,100,50],['y','Pusat Y',0,100,50],['clip','Hanya di gambar',0,1,0,'bool']],run:(s,P)=>{const c=gcanvas(s),x=c.getContext('2d');const w=c.width,h=c.height;const cx=w*P.x/100,cy=h*P.y/100,R0=Math.max(w,h)*P.r/100;const g=x.createRadialGradient(cx,cy,0,cx,cy,R0);const [r,gg,b]=cur3();g.addColorStop(0,`rgba(${r},${gg},${b},1)`);g.addColorStop(1,`rgba(${r},${gg},${b},0)`);x.globalCompositeOperation=P.clip?'source-atop':'source-over';x.fillStyle=g;x.fillRect(0,0,w,h);return c}},
 {id:'speed',cat:'Gradasi & Pola',name:'Garis Kecepatan Manga',ps:[['n','Jumlah',20,400,140],['in','Lubang tengah',0,90,35],['w','Tebal',1,30,6,'px'],['x','Pusat X',0,100,50],['y','Pusat Y',0,100,50]],run:(s,P,k)=>{const c=gcanvas(s),x=c.getContext('2d');const w=c.width,h=c.height,cx=w*P.x/100,cy=h*P.y/100,Rmax=Math.hypot(w,h);x.fillStyle=rgbToHex(...cur3());let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};for(let i=0;i<P.n;i++){const a=rnd()*Math.PI*2,r0=Math.min(w,h)/2*P.in/100*(0.8+rnd()*.4),tw=P.w*k*(.4+rnd());x.beginPath();x.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);x.lineTo(cx+Math.cos(a+tw/Rmax)*Rmax,cy+Math.sin(a+tw/Rmax)*Rmax);x.lineTo(cx+Math.cos(a-tw/Rmax)*Rmax,cy+Math.sin(a-tw/Rmax)*Rmax);x.fill()}return c}},
 {id:'clouds',cat:'Gradasi & Pola',name:'Awan',ps:[['s','Skala',10,400,120,'px'],['seed','Variasi',1,50,1]],run:async(s,P,k)=>{const cl=await runKernel('clouds',newCanvas(s.width,s.height),{s:P.s*k,seed:P.seed,c:cur3()});const c=gcanvas(s);c.getContext('2d').drawImage(cl,0,0);return c}},
 // Glitch & retro
 {id:'noise',cat:'Glitch & Retro',name:'Noise (TV)',ps:[['a','Jumlah',1,100,25],['mono','Mono',0,1,1,'bool']],run:(s,P)=>runKernel('noise',gcanvas(s),{a:P.a,mono:P.mono})},
 {id:'glitch',cat:'Glitch & Retro',name:'Glitch',ps:[['n','Potongan',2,40,12],['d','Geser',1,200,40,'px'],['seed','Variasi',1,50,3]],run:(s,P,k)=>{const c=newCanvas(s.width,s.height),x=c.getContext('2d');let seed=P.seed*977;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};let y=0;const h=s.height;while(y<h){const sh=Math.max(2,rnd()*h*2/P.n);const dx=(rnd()<.5?0:(rnd()*2-1)*P.d*k);x.drawImage(s,0,y,s.width,sh,dx,y,s.width,sh);y+=sh}const r=newCanvas(s.width,s.height),rx=r.getContext('2d');rx.drawImage(c,0,0);rx.globalCompositeOperation='multiply';rx.fillStyle='#ff0000';rx.fillRect(0,0,r.width,r.height);rx.globalCompositeOperation='destination-in';rx.drawImage(c,0,0);x.globalCompositeOperation='lighter';x.globalAlpha=.5;x.drawImage(r,P.d*k*.15,0);freeCanvas(r);return c}},
 {id:'chroma',cat:'Glitch & Retro',name:'Chromatic Aberration',ps:[['s','Geser',1,40,6,'px']],run:(s,P,k)=>runKernel('chroma',gcanvas(s),{s:Math.max(1,P.s*k)})},
 {id:'pixel',cat:'Glitch & Retro',name:'Retro Game (Pixelate)',ps:[['n','Ukuran piksel',2,80,12,'px']],run:(s,P,k)=>{const n=Math.max(1,P.n*k);const sm=newCanvas(Math.max(1,s.width/n),Math.max(1,s.height/n));sm.getContext('2d').drawImage(s,0,0,sm.width,sm.height);const c=newCanvas(s.width,s.height),x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(sm,0,0,c.width,c.height);freeCanvas(sm);return c}},
 {id:'wave',cat:'Glitch & Retro',name:'Gelombang (Wave)',ps:[['a','Amplitudo',1,80,12,'px'],['l','Panjang',10,400,120,'px']],run:(s,P,k)=>runKernel('wave',gcanvas(s),{a:P.a*k,l:P.l*k})},
];
const FX_CATS=[...new Set(FX.map(f=>f.cat))];
let FXS=null; // {fx,P,small,out,s}
function fxView(r){
  const l=act();const s=ensureScratch(r.w,r.h),x=s.getContext('2d');
  x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,r.w,r.h);
  const k=FXS.s;
  if(selActive()){
    x.drawImage(l.canvas,r.x,r.y,r.w,r.h,0,0,r.w,r.h);x.globalCompositeOperation='destination-out';x.drawImage(R.sel,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
    const t=ensureC('fxsel',r.w,r.h),tx=t.getContext('2d');tx.drawImage(FXS.out,r.x*k,r.y*k,r.w*k,r.h*k,0,0,r.w,r.h);tx.globalCompositeOperation='destination-in';tx.drawImage(R.sel,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
    x.globalCompositeOperation='source-over';x.drawImage(t,0,0,r.w,r.h,0,0,r.w,r.h);
  }else x.drawImage(FXS.out,r.x*k,r.y*k,r.w*k,r.h*k,0,0,r.w,r.h);
  return{img:s,sx:0,sy:0};
}
let fxBusy=false,fxAgain=false;
async function fxPreview(){
  if(!FXS)return;if(fxBusy){fxAgain=true;return}fxBusy=true;
  try{const out=await FXS.fx.run(FXS.small,FXS.P,FXS.s);if(!FXS){freeCanvas(out);return}if(FXS.out&&FXS.out!==FXS.small)freeCanvas(FXS.out);FXS.out=out;updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender()}
  catch(e){console.error(e);toast('Filter gagal: '+e.message)}
  finally{fxBusy=false;if(fxAgain){fxAgain=false;fxPreview()}}
}
function fxDefaults(fx){const P={};for(const p of fx.ps){if(p[5]==='curve')P[p[0]]=[[0,0],[.25,.25],[.5,.5],[.75,.75],[1,1]];else P[p[0]]=p[4]}return P}
function fxStart(fx){
  const l=act();if(l.type==='adjust'||l.type==='folder'){toast('Pilih layer gambar dulu');return}
  if(TF)commitTransform();
  const s=Math.min(1,720/Math.max(D.w,D.h));const small=newCanvas(D.w*s,D.h*s);small.getContext('2d').drawImage(l.canvas,0,0,small.width,small.height);
  if(FXS)fxCancel(true);
  FXS={fx,P:fxDefaults(fx),small,out:small,s};
  openFxParams();fxPreview();
}
function fxCancel(silent){if(!FXS)return;const F=FXS;FXS=null;if(F.out!==F.small)freeCanvas(F.out);freeCanvas(F.small);if(!silent){updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender();closeSheet()}}
async function fxApply(){
  if(!FXS)return;const F=FXS;setBusy(true,'Menerapkan filter…');await raf();
  try{
    const l=act();ensureRasterLayer(l);
    const out=await F.fx.run(l.canvas,F.P,1);
    const r={x:0,y:0,w:D.w,h:D.h};const before=copyRegion(l.canvas,r);const x=l.canvas.getContext('2d');
    if(selActive()){x.save();x.globalCompositeOperation='destination-out';x.drawImage(R.sel,0,0);x.restore();const t=gcanvas(out),tx=t.getContext('2d');tx.globalCompositeOperation='destination-in';tx.drawImage(R.sel,0,0);x.drawImage(t,0,0);freeCanvas(t)}
    else{x.clearRect(0,0,D.w,D.h);x.drawImage(out,0,0)}
    freeCanvas(out);
    FXS=null;if(F.out!==F.small)freeCanvas(F.out);freeCanvas(F.small);
    pushUndo({t:'px',id:l.id,r,before,after:copyRegion(l.canvas,r)});
    updateGroupRect(r);requestRender();markDirty();closeSheet();toast(F.fx.name+' diterapkan');
  }catch(e){console.error(e);toast('Filter gagal: '+e.message)}
  finally{setBusy(false)}
}
function openFxSheet(){
  const cat=ST.fxcat||FX_CATS[0];
  openSheet('Filter',`<div class="chips hscroll">${FX_CATS.map(c=>`<button class="chip ${c===cat?'on':''}" data-fc="${c}">${c}</button>`).join('')}</div>
   <div class="fxgrid">${FX.filter(f=>f.cat===cat).map(f=>`<button class="fxcard" data-fx="${f.id}">${esc(f.name)}</button>`).join('')}</div>
   <p class="muted">${FX.length} filter. Pratinjau memakai versi kecil supaya ringan, hasil akhir diproses penuh saat menekan Terapkan.${selActive()?' Filter hanya diterapkan di area seleksi.':''}</p>`,sh=>{
    sh.querySelectorAll('[data-fc]').forEach(b=>b.onclick=()=>{ST.fxcat=b.dataset.fc;saveST();openFxSheet()});
    sh.querySelectorAll('[data-fx]').forEach(b=>b.onclick=()=>fxStart(FX.find(f=>f.id===b.dataset.fx)));
  },'fx');
}
function openFxParams(){
  const F=FXS;const fx=F.fx;
  const row=p=>{const [k,n,mn,mx,def,kind]=p;
    if(Array.isArray(kind))return`<div class="row"><label>${n}</label><select data-fp="${k}" style="flex:1">${kind.map((o,i)=>`<option value="${i}" ${F.P[k]==i?'selected':''}>${o}</option>`).join('')}</select></div>`;
    if(kind==='bool')return`<div class="row"><label>${n}</label><input type="checkbox" data-fp="${k}" ${F.P[k]?'checked':''}></div>`;
    if(kind==='curve')return`<canvas id="curveEd" style="width:100%;height:220px;background:#101014;border-radius:10px;touch-action:none;display:block"></canvas><div class="muted">Geser titik untuk mengubah kurva. Ketuk dua kali di area kosong untuk menambah titik.</div>`;
    return`<div class="row"><label>${n}</label><input type="range" min="${mn}" max="${mx}" value="${F.P[k]}" data-fp="${k}"><span class="val" data-fv="${k}">${F.P[k]}${kind==='px'?'':''}</span></div>`};
  openSheet(fx.name,`${fx.ps.map(row).join('')}${fx.note?`<p class="muted">${fx.note}</p>`:''}<div class="acts" style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="fxBack">Pilih filter lain</button><div style="flex:1"></div><button class="btn" id="fxNo">Batal</button><button class="btn pri" id="fxOk">Terapkan</button></div>`,sh=>{
    sh.querySelectorAll('[data-fp]').forEach(inp=>{const k=inp.dataset.fp;const upd=()=>{F.P[k]=inp.type==='checkbox'?(inp.checked?1:0):+inp.value;const v=sh.querySelector(`[data-fv="${k}"]`);if(v)v.textContent=inp.value;fxPreview()};inp.oninput=upd;inp.onchange=upd});
    $('#fxOk').onclick=fxApply;$('#fxNo').onclick=()=>fxCancel();$('#fxBack').onclick=()=>{fxCancel(true);updateGroupRect({x:0,y:0,w:D.w,h:D.h});requestRender();openFxSheet()};
    const ce=$('#curveEd');if(ce)curveEditor(ce,F.P.curve,()=>fxPreview());
  },'fxp');
  $('#scrim').classList.add('hidden');
}
function curveEditor(cv,pts,onch){
  const r=cv.getBoundingClientRect();cv.width=r.width*DPR;cv.height=r.height*DPR;const x=cv.getContext('2d');let drag=-1;
  const draw=()=>{const W=cv.width,H=cv.height;x.clearRect(0,0,W,H);x.strokeStyle='#333';x.lineWidth=1;for(let i=1;i<4;i++){x.beginPath();x.moveTo(W*i/4,0);x.lineTo(W*i/4,H);x.moveTo(0,H*i/4);x.lineTo(W,H*i/4);x.stroke()}
    const L=curveLut(pts);x.strokeStyle='#4fb0ff';x.lineWidth=2*DPR;x.beginPath();for(let i=0;i<256;i++){const px=i/255*W,py=H-L[i]/255*H;i?x.lineTo(px,py):x.moveTo(px,py)}x.stroke();
    x.fillStyle='#fff';pts.forEach(p=>{x.beginPath();x.arc(p[0]*W,H-p[1]*H,7*DPR,0,7);x.fill()})};
  const pos=e=>{const b=cv.getBoundingClientRect();return[clamp((e.clientX-b.left)/b.width,0,1),clamp(1-(e.clientY-b.top)/b.height,0,1)]};
  cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);const [u,v]=pos(e);let best=-1,bd=.08;pts.forEach((p,i)=>{const d=Math.hypot(p[0]-u,p[1]-v);if(d<bd){bd=d;best=i}});drag=best};
  cv.onpointermove=e=>{if(drag<0)return;const [u,v]=pos(e);const p=pts[drag];if(drag===0)p[1]=v;else if(drag===pts.length-1)p[1]=v;else{p[0]=clamp(u,pts[drag-1][0]+.01,pts[drag+1][0]-.01);p[1]=v}draw();onch()};
  cv.onpointerup=()=>drag=-1;
  cv.ondblclick=e=>{const [u,v]=pos(e);let i=pts.findIndex(p=>p[0]>u);if(i<=0)return;pts.splice(i,0,[u,v]);draw();onch()};
  draw();
}

/* ===================== Adjustment layer ===================== */
const ADJ_KINDS={
  bc:{name:'Kecerahan/Kontras',ps:[['b','Kecerahan',-100,100,0],['c','Kontras',-100,100,0]],f:P=>`brightness(${1+P.b/100}) contrast(${1+P.c/100})`},
  hs:{name:'Hue/Saturasi',ps:[['h','Hue',-180,180,0],['s','Saturasi',-100,100,0],['l','Kecerahan',-100,100,0]],f:P=>`hue-rotate(${P.h}deg) saturate(${1+P.s/100}) brightness(${1+P.l/100})`},
  invert:{name:'Invert',ps:[],f:()=>'invert(1)'},
  gray:{name:'Grayscale',ps:[],f:()=>'grayscale(1)'},
  sepia:{name:'Sepia',ps:[],f:()=>'sepia(1)'},
  blur:{name:'Blur',ps:[['r','Radius',0,40,4]],f:P=>`blur(${P.r}px)`},
};
function adjFilter(l){const k=ADJ_KINDS[l.adj&&l.adj.kind];return k?k.f(l.adj.P||{}):'none'}
function applyAdjTo(target,l){
  const t=ensureC('adj',target.width,target.height),tx=t.getContext('2d');tx.drawImage(target,0,0);
  const x=target.getContext('2d');x.save();x.globalCompositeOperation='source-over';x.globalAlpha=1;x.filter='none';
  x.clearRect(0,0,target.width,target.height);
  if(opa(l)<1)x.drawImage(t,0,0,target.width,target.height,0,0,target.width,target.height);
  x.globalAlpha=opa(l);x.filter=adjFilter(l);x.drawImage(t,0,0,target.width,target.height,0,0,target.width,target.height);x.restore();
}
function ensureRasterLayer(l){if(l.type==='vector'){l.type='raster';l.strokes=null;toast('Layer vektor diubah jadi layer biasa');renderLayerPanel()}}
function openAdjSheet(i){
  const l=L[i];const K=ADJ_KINDS[l.adj.kind];const P0=JSON.parse(JSON.stringify(l.adj));
  openSheet('Adjustment: '+K.name,`<div class="chips hscroll">${Object.entries(ADJ_KINDS).map(([k,v])=>`<button class="chip ${k===l.adj.kind?'on':''}" data-ak="${k}">${v.name}</button>`).join('')}</div>
   ${K.ps.map(([k,n,mn,mx,def])=>`<div class="row"><label>${n}</label><input type="range" min="${mn}" max="${mx}" value="${(l.adj.P||{})[k]??def}" data-ap="${k}"><span class="val" data-av="${k}">${(l.adj.P||{})[k]??def}</span></div>`).join('')}
   <p class="muted">Adjustment layer mengubah tampilan semua layer di bawahnya tanpa merusak gambar aslinya.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn pri" id="adOk">Selesai</button></div>`,sh=>{
    sh.querySelectorAll('[data-ak]').forEach(b=>b.onclick=()=>{const k=b.dataset.ak;const P={};ADJ_KINDS[k].ps.forEach(p=>P[p[0]]=p[4]);l.adj={kind:k,P};l.name=ADJ_KINDS[k].name;adjChanged(i);openAdjSheet(i)});
    sh.querySelectorAll('[data-ap]').forEach(inp=>{inp.oninput=()=>{l.adj.P={...(l.adj.P||{}),[inp.dataset.ap]:+inp.value};sh.querySelector(`[data-av="${inp.dataset.ap}"]`).textContent=inp.value;if(i===A)requestRender()};inp.onchange=()=>adjChanged(i)});
    $('#adOk').onclick=()=>{closeSheet();if(JSON.stringify(P0)!==JSON.stringify(l.adj)){pushUndo({t:'meta',before:[{...metaOf(l),adj:P0}],after:[metaOf(l)]});scheduleSave()}renderLayerPanel()};
  },'adj');
}
async function adjChanged(i){if(i!==A)await refreshAfterMeta(i,false);requestRender();scheduleSave()}
