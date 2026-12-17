// Atlas-only corrections, measured against the north-up overview PNGs.
// For each pair: [side retained by first zone, review radius in game units,
// optional x/y adjustment to the second zone]. The other zone retains the
// opposite side. Only pixels shared by both images are trimmed.
const cuts={
  'commons:ecommons':['left',1400,0,-30], // Match the east–west road, not the /loc just south of it.
  'commons:kithicor':['right',550],
  'ecommons:freportw':['left',650],
  'freportw:freportn':['bottom',240], // The matching above-ground zigzag passage.
  'ecommons:nektulos':['bottom',750],
  'ecommons:nro':['top',650],
  'nektulos:lavastorm':['bottom',620],
  'eastkarana:northkarana':['right',550],
  'eastkarana:beholder':['bottom',560],
  'northkarana:southkarana':['top',700],
  'qey2hh1:qeytoqrg':['right',610],
  'qeynos2:qeynos':['top',220],
  'lakerathe:rathemtn':['left',670],
  'rathemtn:feerrott':['left',600],
  'feerrott:oggok':['bottom',420],
  'feerrott:innothule':['left',580],
  'innothule:sro':['bottom',650],
  'everfrost:halas':['bottom',440],
  'gfaydark:lfaydark':['top',650],
  'gfaydark:butcher':['right',620],
  'lfaydark:steamfont':['left',630],
  'cabeast:cabwest':['right',520]
};

const opposite={left:'right',right:'left',top:'bottom',bottom:'top'};
export function outdoorSeam(from,to) {
  const direct=cuts[`${from}:${to}`], rule=direct||cuts[`${to}:${from}`];
  if (!rule) return null;
  const [keep,radius,dx=0,dy=0]=rule;
  return direct?{keep,radius,dx,dy}:{keep:opposite[keep],radius,dx:-dx,dy:-dy};
}

// Return the shared pixel rectangle on the other zone's side of the seam.
// Its alpha channel is used as the eraser; empty parts never cut away terrain.
export function outdoorTrimRect(tile,other,keep,x,y,radius) {
  let left=Math.max(tile.x,other.x,x-radius), right=Math.min(tile.x+tile.width,other.x+other.width,x+radius);
  let top=Math.max(tile.y,other.y,y-radius), bottom=Math.min(tile.y+tile.height,other.y+other.height,y+radius);
  if (keep==='left') left=Math.max(left,x);
  if (keep==='right') right=Math.min(right,x);
  if (keep==='top') top=Math.max(top,y);
  if (keep==='bottom') bottom=Math.min(bottom,y);
  return left<right && top<bottom?{left,top,width:right-left,height:bottom-top}:null;
}

export const oppositeSeamSide=side=>opposite[side];
