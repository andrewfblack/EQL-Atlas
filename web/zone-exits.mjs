import {readFile} from 'node:fs/promises';

// Both map exporters use the same directed departures, including alternate exits.
export async function readZoneExits() {
  const data=JSON.parse(await readFile(new URL('./zone-exits.json',import.meta.url),'utf8'));
  const modes=new Set(['boat','boat unconfirmed','boat or translocator','portal','translocator','jump','one-way']);
  const exits=new Map();
  for (const [from,destinations] of Object.entries(data)) {
    const rows=[],seen=new Set();
    for (const [to,value] of Object.entries(destinations)) {
      for (const [x,y,z,travel] of Array.isArray(value[0])?value:[value]) {
        const id=`${to}:${x}:${y}:${z}`;
        if (seen.has(id) || from===to || ![from,to].every(k=>/^[a-z][a-z0-9]*$/.test(k)) ||
            ![x,y,z].every(Number.isFinite) || (travel!==undefined && !modes.has(travel))) {
          throw Error(`Invalid or duplicate exit: ${from} → ${id}`);
        }
        seen.add(id);
        rows.push({from,to,x,y,z,travel});
      }
    }
    exits.set(from,rows);
  }
  return exits;
}
