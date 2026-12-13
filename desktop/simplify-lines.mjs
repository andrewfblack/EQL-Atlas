export const contourColor='30,65,45';
const edgeKey=(u,v,color)=>`${Math.min(u.id,v.id)}:${Math.max(u.id,v.id)}:${color}`;

// Only join exact XYZ matches. Crossing floors often share the same XY.
export function simplifyLines(segments) {
  const nodes=new Map(),seen=new Set(),result=[];
  function node(xyz) {
    const key=xyz.join(',');
    if (!nodes.has(key)) nodes.set(key,{xyz,id:nodes.size,edges:[]});
    return nodes.get(key);
  }
  for (const {a,b,color} of segments) {
    const u=node(a),v=node(b);
    const key=edgeKey(u,v,color);
    if (u===v || seen.has(key)) continue;
    seen.add(key);
    const edge={u,v,color};
    u.edges.push(edge);v.edges.push(edge);
  }
  const other=(edge,n)=>edge.u===n?edge.v:edge.u;
  for (const n of nodes.values()) {
    if (n.edges.length!==2) continue;
    const [first,last]=n.edges;
    if (first.color!==last.color) continue;
    const a=other(first,n).xyz,b=n.xyz,c=other(last,n).xyz;
    // Keep elevation peaks, valleys and the ends of level landings.
    if (Math.sign(b[2]-a[2])!==Math.sign(c[2]-b[2])) continue;
    const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-b[0],ey=c[1]-b[1];
    const cosine=first.color===contourColor?0.17:0.77;
    n.join=dx*ex+dy*ey>cosine*Math.hypot(dx,dy)*Math.hypot(ex,ey);
  }
  function trace(start,edge) {
    const {color}=edge,points=[start];
    let current=start;
    while (!edge.used) {
      edge.used=true;
      current=other(edge,current);
      points.push(current);
      if (!current.join || current===start) break;
      edge=current.edges[0]===edge?current.edges[1]:current.edges[0];
    }
    const path=reducePath(points,color===contourColor?3:0.4,seen,color);
    for (let i=1;i<path.length;i++) {
      seen.add(edgeKey(path[i-1],path[i],color));
      result.push({a:path[i-1].xyz,b:path[i].xyz,color});
    }
  }
  // Start with open paths and junctions, then collect any remaining rings.
  for (const n of nodes.values()) if (!n.join) for (const e of n.edges) if (!e.used) trace(n,e);
  for (const n of nodes.values()) for (const e of n.edges) if (!e.used) trace(n,e);
  return result;
}

// Iterative Douglas–Peucker. Bound displacement in map units and separately
// limit height error on ramps, where a small XY change can mean a different floor.
function reducePath(points,tolerance,seen,color) {
  if (points.length<=2) return points;
  const last=points.length-1,stack=[[0,last]],out=[points[0]];
  while (stack.length) {
    const [lo,hi]=stack.pop(),a=points[lo].xyz,b=points[hi].xyz;
    if (hi===lo+1) {out.push(points[hi]);continue;}
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length2=dx*dx+dy*dy;
    // A shortcut over the other side of a narrow loop would erase it.
    let max=seen.has(edgeKey(points[lo],points[hi],color))?-1:1,split=-1;
    for (let i=lo+1;i<hi;i++) {
      const p=points[i].xyz,x=p[0]-a[0],y=p[1]-a[1];
      const t=length2?Math.min(1,Math.max(0,(x*dx+y*dy)/length2)):0;
      const error=Math.max(Math.hypot(x-t*dx,y-t*dy)/tolerance,Math.abs(p[2]-a[2]-t*dz)/0.2);
      if (error>max) {max=error;split=i;}
    }
    if (split<0) out.push(points[hi]);
    else stack.push([split,hi],[lo,split]);
  }
  // Never flatten a closed footprint into a single point or a doubled line.
  return points[0]===points[last] && out.length<4?points:out;
}
