// Limit automatic splitting to interiors: ridges and valleys are not floors.
const interiors=new Set(`befallen blackburrow cazicthule charasis chardok citymist crushbone dalnir droga gukbottom guktop highkeep hole kaesora karnor kedge kurn mistmoore najena nurga paw permafrost qcat runnyeye sebilis soldunga soldungb soltemple unrest veeshan veksar warrens`.split(' '));

function floorCuts(zone,segments) {
  if (!interiors.has(zone)) return [];
  // Keep the existing seven Kurn's Tower color views and line layers aligned.
  if (zone==='kurn') return [-66,-38,-10,26,77,108];
  // Weight level ledges by length, not vertex count, so dense mesh detail
  // and short stair treads don't each produce a separate floor.
  const bins=new Map();
  for (const {a,b} of segments) {
    if (Math.abs(a[2]-b[2])>0.75) continue;
    const z=2*Math.round((a[2]+b[2])/4);
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    bins.set(z,(bins.get(z)||0)+Math.min(length,80));
  }
  const weight=z=>bins.get(z)||0;
  const ranked=[...bins.keys()].map(z=>({z,score:weight(z)+(weight(z-2)+weight(z+2))/2}))
    .sort((a,b)=>b.score-a.score || a.z-b.z);
  const levels=[];
  for (const {z,score} of ranked) {
    if (score<Math.max(650,ranked[0].score*.10) || levels.length===10) break;
    const spacing=score>=ranked[0].score*.28?14:22;
    if (levels.every(h=>Math.abs(h-z)>=spacing)) levels.push(z);
  }
  levels.sort((a,b)=>a-b);
  return levels.slice(1).map((z,i)=>(levels[i]+z)/2);
}

export function dungeonLayers(zone,segments,points) {
  const cuts=floorCuts(zone,segments);
  const layers=Array.from({length:cuts.length+1},()=>[]);
  function layer(z) {
    const i=cuts.findIndex(h=>z<h);
    return layers[i<0?cuts.length:i];
  }
  if (cuts.length) layers[0].push(`# EQL floor cuts: ${cuts.join(',')}`);
  for (const {a,b,color} of segments) {
    const low=Math.min(a[2],b[2]),high=Math.max(a[2],b[2]);
    let start=a;
    // Split ramps at the same XYZ in both files, including descending ramps.
    const emit=end=>{
      if (start[0]!==end[0] || start[1]!==end[1]) layer((start[2]+end[2])/2).push(`L ${start},${end},${color}`);
      start=end;
    };
    if (low!==high && cuts.length) {
      const crossings=cuts.filter(h=>low<h && h<high);
      if (a[2]>b[2]) crossings.reverse();
      for (const h of crossings) {
        const t=(h-a[2])/(b[2]-a[2]);
        const at=i=>Number((a[i]+t*(b[i]-a[i])).toFixed(6));
        emit([at(0),at(1),h]);
      }
    }
    emit(b);
  }
  for (const {z,row} of points) layer(z).push(row);
  return layers;
}
