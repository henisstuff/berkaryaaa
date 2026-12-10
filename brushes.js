'use strict';
/* Perpustakaan kuas. Semua gratis. */
const BRUSH_CATS=[['all','Semua'],['fav','Favorit'],['ink','Pena & Tinta'],['pencil','Pensil & Sketsa'],['paint','Cat Air & Akrilik'],['air','Airbrush, Rambut & Neon'],['pattern','Pola & Screentone'],['custom','Kustom']];
const BRUSHES=[
 // Pena & Tinta
 {id:'dip_hard',cat:'ink',name:'Dip Pen (Hard)',hard:1,spacing:.08,flow:1,taper:true,size:6},
 {id:'dip_soft',cat:'ink',name:'Dip Pen (Soft)',hard:.45,spacing:.08,flow:1,taper:true,size:8},
 {id:'dip_bleed',cat:'ink',name:'Dip Pen (Bleed)',hard:.95,spacing:.08,flow:1,taper:true,size:8,style:'bleed'},
 {id:'fountain',cat:'ink',name:'Fountain Pen (Kaligrafi)',shape:'flat',angle:-45,ratio:.22,hard:1,spacing:.05,flow:1,size:14},
 {id:'felt',cat:'ink',name:'Spidol (Felt Tip)',hard:.92,spacing:.06,flow:1,size:12,opac:.9},
 {id:'love',cat:'ink',name:'Love Pen',shape:'heart',hard:1,spacing:1.25,flow:1,size:24,sizeJit:.25},
 {id:'pixel',cat:'ink',name:'Pena Piksel',pixel:true,flow:1,size:1},
 {id:'outline',cat:'ink',name:'Outline Pen',hard:1,spacing:.06,flow:1,size:16,style:'outline'},
 // Pensil & Sketsa
 {id:'pencil',cat:'pencil',name:'Pensil',hard:.85,spacing:.14,flow:.75,grain:.5,size:4,taper:true},
 {id:'pencil_rough',cat:'pencil',name:'Pensil Kasar',hard:.8,spacing:.2,flow:.55,grain:.7,scatter:.12,size:7,taper:true},
 {id:'mech',cat:'pencil',name:'Pensil Mekanik',hard:.95,spacing:.12,flow:.85,grain:.3,size:2,taper:true},
 {id:'colored',cat:'pencil',name:'Pensil Warna',hard:.75,spacing:.16,flow:.6,grain:.75,size:9,taper:true},
 {id:'wcpencil',cat:'pencil',name:'Pensil Cat Air',hard:.4,spacing:.14,flow:.35,grain:.6,size:14,taper:true},
 {id:'charcoal',cat:'pencil',name:'Arang (Charcoal)',shape:'bristle',hard:.7,spacing:.12,flow:.5,grain:.8,scatter:.08,size:20,follow:true},
 // Cat Air & Akrilik
 {id:'wc_mix',cat:'paint',name:'Watercolor (Mix)',hard:.1,spacing:.08,flow:.12,size:40,style:'wcedge'},
 {id:'wc_opaque',cat:'paint',name:'Watercolor (Opaque)',hard:.35,spacing:.08,flow:.3,size:34},
 {id:'wc_edge',cat:'paint',name:'Watercolor (Edge)',hard:.6,spacing:.07,flow:.4,size:30,style:'wcedge'},
 {id:'bloom',cat:'paint',name:'Ink Bloom (Flat)',shape:'flat',angle:0,ratio:.55,hard:.25,spacing:.08,flow:.2,size:36,style:'bleed'},
 {id:'acrylic',cat:'paint',name:'Acrylic (Mix)',shape:'bristle',hard:.9,spacing:.06,flow:.8,grain:.25,size:24,follow:true},
 {id:'oil',cat:'paint',name:'Oil (Rough)',shape:'bristle',hard:.9,spacing:.05,flow:.9,grain:.45,size:30,follow:true},
 {id:'gouache',cat:'paint',name:'Gouache',hard:.85,spacing:.06,flow:.95,grain:.15,size:22},
 {id:'blur_marker',cat:'paint',name:'Blurring Marker',hard:.2,spacing:.06,flow:.25,size:30},
 // Airbrush, Rambut & Neon
 {id:'air',cat:'air',name:'Airbrush',hard:0,spacing:.1,flow:.07,size:70},
 {id:'air_particle',cat:'air',name:'Airbrush (Particle)',shape:'particle',hard:1,spacing:.25,flow:.6,size:60},
 {id:'hair',cat:'air',name:'Rambut (Strands)',shape:'hair',hard:1,spacing:.04,flow:.55,size:22,follow:true,taper:true},
 {id:'hair_gloss',cat:'air',name:'Hair Gloss',shape:'hair',hard:1,spacing:.04,flow:.35,size:18,follow:true,taper:true,lighten:true},
 {id:'neon',cat:'air',name:'Neon (Add)',hard:.9,spacing:.06,flow:1,size:10,style:'neon',op:'lighter'},
 {id:'glitter',cat:'air',name:'Glitter & Sequins',shape:'star',hard:1,spacing:.6,flow:1,size:26,scatter:.6,sizeJit:.6,hueJit:true},
 // Pola & Screentone
 {id:'stripes',cat:'pattern',name:'Garis Horizontal',hard:1,spacing:.06,flow:1,size:40,style:'stripes'},
 {id:'dotpen',cat:'pattern',name:'Dot Pen',hard:1,spacing:1.6,flow:1,size:10},
 {id:'halftone',cat:'pattern',name:'Tilt Mesh (Halftone)',hard:1,spacing:.06,flow:1,size:50,style:'halftone'},
 {id:'vintage',cat:'pattern',name:'Vintage Dot Mesh',hard:.9,spacing:.06,flow:1,size:50,style:'vintage'},
 {id:'diag',cat:'pattern',name:'Garis Diagonal',hard:1,spacing:.06,flow:1,size:40,style:'diag'},
 // Penghapus
 {id:'soft_erase',cat:'air',name:'Penghapus Lembut',hard:.15,spacing:.1,flow:.25,size:50,erase:true},
];
const BRUSH={};BRUSHES.forEach(b=>BRUSH[b.id]=b);
const BRUSH_SLIDERS=[['spacing','Jarak',.02,2,.01],['hard','Kekerasan',0,1,.01],['flow','Flow',.02,1,.01],['scatter','Sebar (Jitter)',0,1,.01],['grain','Tekstur',0,1,.01],['sizeJit','Variasi ukuran',0,1,.01]];
