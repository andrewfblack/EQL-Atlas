// Original vector illustration. Regenerate with: node web/draw-odus.mjs
import { writeFileSync } from 'node:fs';

let seed = 281437;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const range = (lo, hi) => lo + (hi - lo) * rand();
const pick = items => items[Math.floor(rand() * items.length)];
const n = value => Number(value.toFixed(2));
const path = (d, attr = '') => `<path d="${d}" ${attr}/>`;
const use = (id, x, y, s, flip = 1) => `<use href="#${id}" xlink:href="#${id}" transform="translate(${n(x)} ${n(y)}) scale(${n(s * flip)} ${n(s)})"/>`;
const group = (id, art, attr = '') => `<g id="${id}" ${attr}>${art.join('\n')}</g>`;

// The shape is drawn in map coordinates, not extracted from image pixels.
const mainland = 'M517 100q25-13 49-13l18-4 15 8-9 9 3 9-19 12-13 17-4 13 8 12-4 10 12 9 4 15 10 13-3 10 17 9 12 19 20 10 21-2 24 12 11-5 16 7 15-2 19-13-4 17 8 11-3 22 10 10 3 14-8 7 6 11-1 17 13 21 6 16-5 16 14 17-1 11-17 3 2 13 15 13-14 4 1 12 12 27 7 17-10 17 1 22 15 9-6 13-13 4-1 18 5 18 16 16 7 16-7 16 17 14 7 16-5 16-18 6-4 17 5 18-2 17 9 12-3 19 11 13-5 17 10 8 8 17-9 14-14 3 4 14-18 5-21-18-9-19-17-16-8-16-13-9-6-22-11-10-11-24-10-18 3-20 8-15-10-10 1-18-10-10-16 2-7-8-23 3-21-8-14 9-17 2-11 12 5 11-19 4-10 14-22-1 6 17-18 10-12 14 10 10-21 2-7 14-20 2 20 16 7 14-31 1-18-6-13 9 15 11 3 12-20 5-12-10-20 10-19 4-9 14-26 6-16 22-1 22-15 22-2 21-12 15-5 19-20 14-8 11 Q330 989 335 965l-3-18 6-24-6-19 2-24-9-21 4-17-8-21-6-29-15-21-5-22-13-19 10-21 13-7 6-22 15-13 7-21 18-14 6-20 19-10 11-17 23-11 12-18-3-11-15 5-14 10-22 6-17 12-19 3-19 12-12-3-5-26-10-17-4-21-11-19-2-20-13-27-5-21-12-20 3-19 14-18 14-8 7-19 17-11 6-15 15-8 13-16 20-6 14-17 21-12 11-17 24-7 12-15 19-3 10-16 18-7-5-13 7-12 19-12z';
const kerra = 'M270 546l14 6 5 15 16 6 3 22-9 14-17 5-7 13 10 12 1 14-12 3-8 19-19 3-9 18-15-5-4-16-14-10 6-18-13-13 2-19-11-13 2-13 19-10 3-16 18-6 15 4z';
const crossing = 'M976 352l13 13 18-2 10 7 17-13 21 1 21 5 18 15 8 17-9 14-17 6-13 16 6 13-9 15 12 12-9 14-16 3-19 17-18 2-12 13-20-4-16 9-13-4 6-18 8-17-3-16-12-8 1-23 11-17-2-15 10-11 1-15z';
const islands = [kerra,crossing,'M197 714l11-9 16 4 6 13-5 11-19 4-15-8z','M1025 538q14-10 31-2l8 5-36 2z','M1097 431l8-12 5 4-9 14z','M378 902l8-10 6 1-7 12z'];
const land = [mainland, ...islands].join(' ');
const lake = 'M686 307q12-9 20 2 6 8 0 19-4 8 5 13l13 7q11 8-1 18-5 4 0 13l8 9q-11 10-21 5-8-4-13-12-15 1-18-13-4-9 2-17-13-7-6-16l9-6q-5-9 2-22z';
const riverWest = 'M598 380q-26 3-48 27t-39 29q-25 0-26 20t-10 24q-12 6-26 11t-24 23q-22 21-50 29t-59 42';
const riverEast = 'M676 436q-7 12-23 25t-11 31q31 11 27 31-4 11-16 18-15 15 7 30t38 26q12 13 1 37t-14 51q-7 22-38 31';
const plateau = 'M350 285q27 9 44 36t46 41q16-8 43 13t63-8q15-14 24-19 6-7 10-20';
const colors = ['#514734','#62533b','#745c43','#826749','#5e5943'];
const defs = [
  `<radialGradient id="paper" cx="47%" cy="38%" r="71%"><stop stop-color="#f3e2bb"/><stop offset=".72" stop-color="#e8d0a2"/><stop offset="1" stop-color="#d9b884"/></radialGradient>`,
  `<linearGradient id="earth" x2=".77" y2="1"><stop stop-color="#a7a45e"/><stop offset=".55" stop-color="#999354"/><stop offset="1" stop-color="#b49b63"/></linearGradient>`,
  `<linearGradient id="meadow" x2=".68" y2="1"><stop stop-color="#b9bc76"/><stop offset="1" stop-color="#818950"/></linearGradient>`,
  `<linearGradient id="wastes" x2=".72" y2="1"><stop stop-color="#625445"/><stop offset=".8" stop-color="#947b58"/><stop offset="1" stop-color="#b19964"/></linearGradient>`,
  `<linearGradient id="lake-blue" x2=".45" y2="1"><stop stop-color="#a1c4c4"/><stop offset=".49" stop-color="#648f9b"/><stop offset="1" stop-color="#79a8ac"/></linearGradient>`,
  `<radialGradient id="chasm"><stop stop-color="#221e1a"/><stop offset=".63" stop-color="#302722"/><stop offset=".83" stop-color="#594333"/><stop offset="1" stop-color="#806246"/></radialGradient>`,
  `<clipPath id="land"><path d="${land}"/></clipPath>`,
  `<clipPath id="lake"><path d="${lake}"/></clipPath>`,
  ...[['green','#737e49'],['dust','#a7905e'],['gold','#c4a86c'],['snow','#e9e2c9'],['moor','#51483d']].map(([id,c])=>`<radialGradient id="wash-${id}"><stop offset=".17" stop-color="${c}" stop-opacity=".94"/><stop offset=".76" stop-color="${c}" stop-opacity=".48"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`),
];

// Reusable illustrated trees. Their base is (0, 0), so stands layer by depth.
for (let i = 0; i < 6; i++) {
  const h = range(16, 24), w = range(4.2, 7.3);
  const green = ['#475238','#535a34','#354739','#62663b','#4c5331','#425541'][i];
  const d = `M0 ${n(-h)}q${n(w*.35)} 5 ${n(w*.64)} 8l-1-.3 2.7 5-1.7-.45 2.4 4.9q${n(-w)} 3 ${n(-w*2)} .3l2.5-5-1.7.5 2.5-5-1.1.4z`;
  defs.push(`<g id="pine-${i}"><ellipse cx="2" cy="-.8" rx="${n(w*.87)}" ry="1.45" fill="#343024" opacity=".19"/>${path('M-.63 -5v5l1.25-.4v-4.6z','fill="#5b432e"')}${path(d, `fill="${green}" stroke="#323729" stroke-width=".65"`)}${path(`M-.1 ${n(-h+2)}l${n(-w*.34)} 6 1.6-.6-3.3 5.8 2.7-1.05-3.4 5.35q2.1 1 4.3-.25z`, 'fill="#adc083" opacity=".37"')}${path('M-.2 -8l3 1m-3 1 4 1m-4 1 5 1','stroke="#22271f" stroke-width=".47" opacity=".46" fill="none"') }</g>`);
}

// Mountain silhouettes and their ridgelines are separate ink and wash shapes.
for (let i = 0; i < 20; i++) {
  const a=range(-16,-8), b=range(8,21), peak=range(-38,-23), width=range(29,43);
  const edge=`M${n(-width)} -1l12-8 7-9 7 2 9-15 ${n(a+width-35)} -6L${n(a)} ${n(peak)}l5 3 7 10 5-2 7 8 7-3 7 6 ${n(b/2)} 10 11 5q-7 2-13 1-10 4-20 1-19 5-37 0z`;
  defs.push(`<g id="ridge-${i}">${path(edge,`fill="${pick(colors)}" stroke="#493a2d" stroke-width=".85" stroke-linejoin="round"`)}${path(`M${n(-width+2)} -2l11-8 7-8 10 1L${n(a)} ${n(peak)}l5 4 7 9-5-2-5 12-5 3-5 10-11 1-6-2z`, `fill="${pick(['#b59a6a','#a78b62','#c4a376','#9c8258'])}" opacity=".89"`)}${path(`M${n(a+2)} ${n(peak+4)}l8 11 5 2 7 11-9-3-7-6-3 5-5 5 2-12z`, 'fill="#3f362b" opacity=".62"')}${path(`M${n(a)} ${n(peak+1)}l-2 7-3 6-5 3-5 7m17-18 4 5 5 1m-33 15 10-4m35 5 8 3`, 'fill="none" stroke="#e4c28c" stroke-width=".8" opacity=".58"')}${path('M-28 -3l6-2m-1-3 7-3m-1-3 5-3m2 12 5-2m18-8 5 5 7 2m-7 4 11 1m-29-5 6-4', 'fill="none" stroke="#44382a" stroke-width=".71" opacity=".71"')}</g>`);
}

const backing = ['<rect width="1200" height="1050" fill="url(#paper)"/>'];
for (let i=0;i<450;i++) {
  const x=range(13,1190), y=range(12,1040), w=range(1.5,65), h=range(.4,9);
  backing.push(path(`M${n(x)} ${n(y)}q${n(w*.45)} ${n(-h)} ${n(w)} ${n(-h*.2)}q${n(-w*.4)} ${n(h*.67)} ${n(-w)} ${n(h*.2)}z`, `fill="${pick(['#ab8052','#fcf0d2','#c18e52'])}" opacity="${n(range(.04,.13))}"`));
}
const surf = [path(land,'fill="none" stroke="#879693" stroke-width="21" opacity=".11"'),path(land,'fill="none" stroke="#839891" stroke-width="12" opacity=".18"'),path(land,'fill="none" stroke="#f6e9c8" stroke-width="7" opacity=".72"'),path(land,'fill="none" stroke="#819990" stroke-width="3.5" stroke-dasharray="13 4 3 7 23 9" opacity=".38"')];
for (const [x,y,w] of [[240,450,30],[875,296,40],[886,666,35],[892,801,50],[438,840,42],[807,546,36],[177,793,44],[1058,572,35],[794,391,28],[158,502,32],[666,918,36],[1100,320,36]]) {
  for (let j=0;j<3;j++) {
    const l=w*range(.3,1), x0=x+range(-12,12), y0=y+j*4+range(-1,1);
    surf.push(path(`M${n(x0)} ${n(y0)}q${n(l*.21)} -2 ${n(l*.41)} -.4t${n(l*.59)} -.1`, 'fill="none" stroke="#7b948e" stroke-width=".85" opacity=".64" stroke-linecap="round"'));
  }
}

const terrain = [path(land,'fill="url(#earth)"'),path('M289 281Q346 253 352 210L490 98 600 72 638 238q-29 51-57 91-8 57-54 50l-37 6-40-19q-37 3-60-24l-36-36z','fill="url(#meadow)"'),path(kerra,'fill="#b4a066"')];
for(const [x,y,rx,ry,key,rot] of [[417,449,125,154,'green',-19],[486,510,103,142,'green',20],[382,733,164,204,'moor',13],[361,907,115,157,'moor',13],[732,634,82,180,'dust',-23],[775,746,74,193,'gold',-17],[602,543,113,89,'snow',-12],[627,542,61,54,'snow',11],[503,259,103,105,'gold',-20],[393,640,83,92,'dust',-22]]) terrain.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${x} ${y})" fill="url(#wash-${key})"/>`);
for (let i=0;i<3500;i++) {
  const x=range(182,1110), y=range(82,1007), w=range(.4,5), h=range(.2,1.35);
  terrain.push(path(`M${n(x)} ${n(y)}q${n(w*.53)} ${n(-h)} ${n(w)} -.2l${n(-w*.82)} ${n(h)}z`, `fill="${pick(['#f8e4ad','#d3bf87','#554630','#635737'])}" opacity="${n(range(.095,.38))}"`));
}

const contours = [];
for (const [x,y,s,w] of [[525,160,1,63],[473,236,1,71],[592,205,.9,45],[747,447,1,42],[746,590,1,53],[762,759,.85,64],[482,799,.9,51],[411,889,.8,45],[244,649,.6,40],[1026,484,.6,42]]) {
  for (let i=0;i<12;i++) {const dx=range(-w,w), dy=range(-32,32);contours.push(path(`M${n(x+dx)} ${n(y+dy)}q4 ${n(-3*s)} ${n(range(8,16)*s)} -.5t${n(range(2,8)*s)} 1.7`, `fill="none" stroke="${pick(['#f1dba4','#6e6747','#ab8a59'])}" stroke-width="${n(range(.36,.83))}" opacity=".54"`));}
}

const cliffs=[path(plateau,'fill="none" stroke="#544331" stroke-width="14"'),path(plateau,'fill="none" stroke="#9a7951" stroke-width="9"'),path(plateau,'fill="none" stroke="#d3be86" stroke-width="2.8"')];
const cliffEdge=[[350,285],[376,299],[394,321],[420,349],[440,362],[469,364],[490,377],[514,380],[545,368],[569,348]];
for(let j=1;j<cliffEdge.length;j++) for(let i=0;i<8;i++) {
  const [ax,ay]=cliffEdge[j-1], [bx,by]=cliffEdge[j], t=i/8, x=ax+(bx-ax)*t, y=ay+(by-ay)*t+range(2,6);
  cliffs.push(path(`M${n(x)} ${n(y-4)}q-2 4 ${n(range(-2,2))} ${n(range(6,13))}`, `fill="none" stroke="${pick(['#594330','#45392b','#b69763'])}" stroke-width="${n(range(.65,1.55))}" opacity=".88"`));
}

const mountains=[];
const belts = [
  [[566,360],[612,358],[656,374],[693,407],[660,442],[623,452],[596,470],[702,495],[727,525],[708,580],[615,610],[538,592],[494,626]],
  [[320,683],[367,697],[439,708],[502,724],[533,775],[478,807],[435,836],[395,871],[371,924]],
  [[744,563],[768,619],[769,667],[783,750],[802,816]],
];
for(const belt of belts) for(const [x,y] of belt) for(let i=0;i<12;i++)
  mountains.push([x+range(-38,38),y+range(-23,23),range(.28,.82),Math.floor(range(0,20)),rand()<.5?-1:1]);
mountains.push([1024,451,1.1,5,1],[1011,450,.69,2,-1],[1045,457,.66,3,1]);

const forest=[];
const groves=[[365,375,57,52,113],[383,431,52,55,104],[405,487,57,59,123],[466,514,43,60,93],[514,457,40,35,69],[500,552,31,51,50],[489,207,75,66,57],[610,644,48,32,38],[665,663,36,25,32],[980,422,14,38,24],[1058,403,25,26,38],[1013,499,46,12,24],[253,603,35,37,25]];
for (const [x,y,rx,ry,count] of groves) for(let i=0;i<count;i++) {
  const a=range(0,Math.PI*2), r=Math.sqrt(rand()), px=x+Math.cos(a)*r*rx, py=y+Math.sin(a)*r*ry;
  // Give the streets, river corridor and landmark forecourts room to read.
  if ((Math.abs(px-(316+(585-py)*1.4))<9 && py>474 && py<585) || (px>511 && px<636 && py>259 && py<363)) continue;
  forest.push([px,py,range(.24,.7),Math.floor(range(0,6))]);
}

const water=[];
for(const d of [riverWest,riverEast]) water.push(path(d,'fill="none" stroke="#554f3d" stroke-width="7.6"'),path(d,'fill="none" stroke="#a9a278" stroke-width="6.2"'),path(d,'fill="none" stroke="#719aa1" stroke-width="4.7"'),path(d,'fill="none" stroke="#b0c9bb" stroke-width="1" stroke-dasharray="12 3 3 5"'));
water.push(path(lake,'fill="url(#lake-blue)" stroke="#574c38" stroke-width="2.1"'),`<g clip-path="url(#lake)">${path(lake,'fill="none" stroke="#b9cead" stroke-width="7" opacity=".65"')}${path(lake,'fill="none" stroke="#537e88" stroke-width="2.6" opacity=".85"')}${path('M684 317q9-7 18-3m-16 9q5-4 11-2m-14 28q8-5 16-4m12 10 7 2m-23 10 10 1m3 12 13 4m-23-49 5 1','stroke="#c5dbcc" stroke-width=".85" fill="none" opacity=".84"')}</g>`);

// Thin shore-ledge cuts and a few broad strokes make the cliff faces read
// at world view; the smaller fissures survive the deep-zoom crop.
const shelf = [path(land,'fill="none" stroke="#564530" stroke-width="11" opacity=".22" stroke-dasharray="64 10 24 36 91 20"'),path(land,'fill="none" stroke="#e0c08b" stroke-width="5.8" opacity=".6" stroke-dasharray="13 5 32 14 8 7"')];
const rockPass=[
  ['M350 289q29 11 47 41t43 38q19-3 38 8t34 8q36 1 66-33', '#483b2b', 5.4, .52],
  ['M370 302q13 9 25 27m5 7 11 11m7 7 12 7m17 4q13 0 24 7m5 4 11 3m14 3 16-1m10-1 14-6m7-4 15-12', '#e0ba81', 1.15, .81],
  ['M604 469l13-8 9-14 14-7m-3 21 12-6 11-13m-22 42 7-6 10-2m41 38 13-8 17-16m-17 35 13-7m-147 66 15-7 7-14 9-3m-7 23 13-6 4-6', '#71563c', 1.15, .64],
  ['M616 470l9-8 14-6m62 76 13-4 10-9m-131 67 13-7m7 1 8-5', '#e4cea1', .76, .85],
];
for(const [d,c,w,a] of rockPass) shelf.push(path(d,`fill="none" stroke="${c}" stroke-width="${w}" opacity="${a}" stroke-linecap="round"`));

function tower(x,y,s,kind=0) {
  const h=kind===0?57:kind===1?35:24;
  const w=kind===0?21:kind===1?15:12;
  let out=`<g transform="translate(${x} ${y}) scale(${s})" stroke-linejoin="round">`;
  out+=path(`M${-w/2-4} -4l17-10 22 5-17 13z`, 'fill="#29271d" opacity=".35"');
  out+=path(`M${-w/2} -5v${-h+5}l${w/2} 4 ${w/2} -5V-5L0 2z`, 'fill="#6d6d5b" stroke="#352d26" stroke-width="1.2"');
  out+=path(`M0 ${-h+4}l${w/2} -5V-5L0 2z`, 'fill="#4e5248"');
  for(let r=0;r<Math.floor(h/3.4);r++) {
    const yy=-5-r*3.4;
    out+=path(`M${-w/2+.5} ${n(yy-2.8)}l${w/2-.5} 4 ${w/2-.55} -5`, 'fill="none" stroke="#39382f" stroke-width=".53" opacity=".84"');
    for(let b=0;b<4;b++) {const bx=-w/2+2+b*w/4+(r%2)*.85, by=yy-2.44+(bx<0?4*(bx+w/2)/(w/2):4-5*bx/(w/2));if(bx<w/2-1.3)out+=path(`M${n(bx)} ${n(by)}v2.2m.38-1.9h.86`, `fill="none" stroke="${pick(['#ac9e7e','#494a3e','#8e8d76'])}" stroke-width=".49"`);}
  }
  for(let yy=-h+14;yy<-8;yy+=13) {
    out+=path(`M-6 ${yy+3}v-4q1-2 2.6 0v5z M4 ${yy+4}v-4q1-2.1 2.4-1v4z`,'fill="#2a2c26" stroke="#9a8d71" stroke-width=".45"');
  }
  out+=path(`M${-w/2-1.3} ${-h+1}l-1-5 4-2 .2 2.7 2.7 1 .2-3.2 3.6-1.6 .2 3.1 3.9-1.9 1.8 1.5 -.2 3.1 3.3-1.6 1.7 1.3 .1 6.2L0 ${-h+6}z`, 'fill="#a29a7a" stroke="#39352a" stroke-width=".9"');
  out+=path(`M${-w/2-.9} ${-h+.6}L0 ${-h+5}l${w/2+1} -5.7m-3.3 1.6v2m-4.1-.3v1.6m-6.2-2.8v1.3m-4.7-3v1.9`, 'fill="none" stroke="#5e5745" stroke-width=".7"');
  return out+'</g>';
}
function house(x,y,s,roof='#875647') {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="#45372c" stroke-width=".75" stroke-linejoin="round">
  <path d="M-10-5v-8l8-5 11 3v10L1 1z" fill="#9e8966"/><path d="M1-8 9-15v10L1 1z" fill="#675644"/>
  <path d="M-12-11l3-7 11-5 9 8L1-7z" fill="${roof}"/><path d="M-9-18 1-7 11-15 2-23z" fill="#6d453d" stroke="none" opacity=".61"/>
  <path d="M-10-14 0-9m-8-7 9 4m.5-8 7 6m-4-6 5 4" fill="none" stroke="#c09573" stroke-width=".48"/><path d="M-5-4v-4l2 1v4m8-3v-4l2-1v4" fill="#33312a" stroke="none"/></g>`;
}
function pier(x,y,s,angle=0) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})"><path d="M0 0v22h7V4l12 2V0z" fill="#776449" stroke="#4b3c2e" stroke-width=".85"/><path d="M1 4h5M1 7h5M1 10h5M1 13h5M1 16h5M1 19h5m3-19v4m3-4v4m3-4v5" fill="none" stroke="#c3a776" stroke-width=".65"/><path d="M-.75 3v5m8-4v5M-.75 16v6m8-6v7m10-23v7" fill="none" stroke="#4b3c2e" stroke-width="1.25"/></g>`;
}

const places = [];
// Erudin: twin towers on the plateau, with smaller roofs stepping down to the quay.
places.push(path('M530 328q27-21 70-14l28 13-9 19-42 16-30-13z','fill="#a49869" stroke="#6a6043" stroke-width=".8"'));
places.push(path('M602 300l13-4 13 9 4 9 12 5 5 8-15 9-13-3-10-10-13-3z','fill="#958770" stroke="#4e4434" stroke-width="1.1"'),path('M607 304l9-3 11 7 4 9 14 8-12 6-12-5-9-10-11-1z','fill="#b6a783"'),path('M612 304l-.9 3m4-.7 3 3m1-2 3 3m-6 1 3 2m4-1 2 3m-4 2 3 2m4-1 4 4m-10-2 4 4m6-1 3 1m-.8 2 5-2','fill="none" stroke="#74664e" stroke-width=".55"'));
places.push(pier(615,323,.92,-53),pier(621,329,.68,-47),tower(568,326,.98),tower(595,320,1.05),house(602,324,.72),house(616,329,.75),house(543,333,.87),house(553,338,1),tower(568,340,.76,1),house(581,344,1.12),house(596,343,.86),house(563,350,.94),house(609,341,.78));
places.push(path('M537 337l7 11 22 9 17 3 21-9 9-9v-4l-12 8-19 8-16-3-21-8-8-10z','fill="#7b7663" stroke="#4d4132" stroke-width="1"'),path('M548 346l9 4 9 3 15 4 9-4 10-3 8-6','fill="none" stroke="#c2ae84" stroke-width=".66" stroke-dasharray="2 1"'));
places.push(path('M575 356l.2-4.1q2.7-3.9 6.3-1.5l.4 6.5z','fill="#514838" stroke="#3c3429" stroke-width=".8"'),path('M574.8 356.3l.2-4.3q3-4.7 6.9-1.7l.4 6','fill="none" stroke="#d7bf91" stroke-width=".85"'),path('M576.8 354.8l.05-2.47m1.56 2.53v-3.17m1.57 3.73-.1-3.35','fill="none" stroke="#a28962" stroke-width=".49"'),path('M574.5 359.9l5.1 1.6 3.8-1.4m-8 2.15 4.1 1.15 3.45-1.2m-6.6 2.13 3.08.92 2.95-.9','fill="none" stroke="#6e5c42" stroke-width=".68"'));
places.push(path('M631 322q2-1 4-1.1m-.5 2.4 3.2-.9m-6.9 3.2 2-1.1m-6 3.5 2.1-1.2','fill="none" stroke="#d4bd8c" stroke-width=".66" stroke-linecap="round"'));
// Paineel and the Hole: dark broken terraces, stonework and an open chasm.
places.push(path('M338 713l6-16 13-8 19-9 13 2 9-4 13 7 10 3 13 13 2 14-4 7 1 9-14 13-11 5-14 3-20-7-12-3-12-9z','fill="#8f7152" stroke="#584735" stroke-width="1.2"'),path('M345 713l5-14 14-10 17-5 19 1 22 12 9 16-5 16-10 8-20 7-21-3-16-8z','fill="url(#chasm)" stroke="#534335" stroke-width="2.5"'));
places.push(path('M344 710l10-13 14-7 13-3m4-3 9 .9 6 3m4 1 10 5 6 5m1 4 4 8-.4 5m0 6-5 5-6 2m-3 3-8 4-7.5.9m-6-.1-10-2-5-2m-5-2-9-5-4-5','fill="none" stroke="#c6a476" stroke-width="1.05" opacity=".85"'),path('M351 710l8-9-2 6 3 4-5 7 4 4m7-27 9-5 2 4-6 3-2 7m16-13 5 3-4 7 6 3m9-11 8 5-4 4 4 7m8-2 5 6-6 5-5-2m4 11-7 3-6-1-3 4m-6 1-10-2-5-4m-5 2-8-6 3-3','fill="none" stroke="#403126" stroke-width=".85" stroke-linecap="round"'));
for(let i=0;i<40;i++) {
  const a=i*Math.PI/20, rx=range(40,48), ry=range(26,34), x=387+Math.cos(a)*rx, y=715+Math.sin(a)*ry;
  places.push(path(`M${n(x)} ${n(y)}l${n(Math.cos(a)*range(4,11))} ${n(Math.sin(a)*range(3,7))}`,`fill="none" stroke="${pick(['#342a23','#b39265','#5b4535'])}" stroke-width="${n(range(.58,1.23))}"`));
}
places.push(tower(350,708,.72,1),tower(445,721,.78,1),house(444,745,.78,'#78634a'),house(335,739,.67,'#77634d'),house(415,753,.63,'#695745'));
for(let i=0;i<11;i++) {
  const x=range(350,430),y=range(744,766),h=range(3,10);
  places.push(path(`M${n(x)} ${n(y)}v${n(-h)}l3-1 2 1.3v${n(h-.8)}l-2 1.3z`,'fill="#8f754f" stroke="#47382b" stroke-width=".7"'));
}
// Erud’s Crossing and the settlements on Kerra Island.
places.push(path('M1005 422l12-13 10-12 7 3 8 17 14 12-16-6-9 8-7-10-11 8z','fill="#625044" stroke="#46392e" stroke-width="1.3"'),path('M1023 405l5-4 5 2-4 4 2 6-5 7-2 7m8-22 5 6 1 7 8 6','fill="none" stroke="#bb633e" stroke-width="2.4" stroke-linecap="round"'),path('M1025 404l3-1 2 1-3 3-2 6','fill="none" stroke="#ecc470" stroke-width="1.1"'));
places.push(pier(1065,476,.65,-40),pier(240,681,.63,18),pier(679,691,.54,-15),house(222,617,.63),house(233,625,.58),house(239,643,.65),house(249,664,.55),house(678,688,.68),house(447,486,.53),house(460,474,.55));
places.push(path('M435 506q8-10 18-6l12 6 1 5q-19-10-33 0z','fill="#99856b" stroke="#4c3c2d" stroke-width=".9"'),path('M436 507q11-7 23 0','fill="none" stroke="#d4be8b" stroke-width=".8" stroke-dasharray="1.5 1"'));

const roads = [
 'M542 342q-19 16-29 45t-24 29q-11 14-20 38l-21 44q-11 18-36 27-29 17-42 38t-22 49q-13 27-2 47l4 34',
 'M583 354q-5 18 5 32t-4 35q-10 21-2 43t17 53q-9 29-5 51t14 41q8 16 16 39l24 66',
 'M354 693q-10 14-13 31t3 27q14 40 39 48l48 5',
].flatMap(d=>[path(d,'fill="none" stroke="#60573b" stroke-width="2.8" opacity=".48"'),path(d,'fill="none" stroke="#cfb583" stroke-width="1.6" opacity=".8"'),path(d,'fill="none" stroke="#e0c595" stroke-width=".5" stroke-dasharray="3 2 1 1"')]);

// Draw an original small sailing ship to balance the open parchment.
const ship = `<g transform="translate(866 480) rotate(-12)" stroke-linecap="round" stroke-linejoin="round">
<path d="M-29 22q30 9 62-1M-34 28q12 5 29 3m10 1q16 0 24-4m-64-12-9 1" fill="none" stroke="#879d96" stroke-width="1.2"/>
<path d="M-29 12q25 13 59-1l-11 13q-27 6-43-4z" fill="#805537" stroke="#42352b" stroke-width="1.5"/>
<path d="M-23 17q22 10 45 0m-41 5q18 5 35 1M-15 14v-39m22 45v-60m15 54v-35" fill="none" stroke="#523c2a" stroke-width="1.15"/>
<path d="M-16-22q-9 11-9 26 8 6 19 2-5-12-5-27zM6-34q-13 10-16 28 12 8 26 5-7-17-5-32zM20-15q-7 7-7 22 8 4 13 1-4-10-2-21z" fill="#d8bd87" stroke="#745c3d" stroke-width=".86"/>
<path d="M-15-21q-5 9-5 24m25-33Q-2-20-3-8m12-23Q5-22 6-6m14-6q-4 7-4 17M-23 4l15 15M24 8l-11 12" stroke="#9c8153" fill="none" stroke-width=".74"/>
<path d="M7-39q6 1 12 6-7 0-12-2z" fill="#976044" stroke="#654734" stroke-width=".6"/>
</g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1200 1050" width="1200" height="1050" role="img" aria-labelledby="title description">
<title id="title">Odus — illustrated atlas pilot</title>
<desc id="description">Label-free original vector illustration of Odus, including Erudin, the Vasty Deep, Toxxulia Forest, Stonebrunt Mountains, Paineel, Kerra Island and Erud’s Crossing.</desc>
<defs>${defs.join('\n')}</defs>
${group('parchment',backing)}
${group('sea-and-surf',surf)}
<g clip-path="url(#land)">
${group('terrain',terrain)}
${group('land-hatching',contours)}
${group('plateau-cliffs',cliffs)}
${group('roads',roads)}
${group('stonebrunt-and-foothills',mountains.sort((a,b)=>a[1]-b[1]).map(([x,y,s,id,f])=>use(`ridge-${id}`,x,y,s,f)))}
${group('coastal-ledges-and-rock-faces',shelf)}
${group('rivers-and-lake',water)}
${group('forests',forest.sort((a,b)=>a[1]-b[1]).map(([x,y,s,id])=>use(`pine-${id}`,x,y,s)))}
</g>
${path(land,'fill="none" stroke="#574533" stroke-width="1.65" stroke-linejoin="round"')}
${group('towns-and-landmarks',places)}
${group('sailing-ship',[ship])}
</svg>\n`;
writeFileSync(new URL('odus-vector-pilot.svg', import.meta.url), svg);
