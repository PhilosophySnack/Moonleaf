import shapes from './疾跑腕踝校形.json' with {type:'json'};
import {decode64} from '../预览/skin.mjs';

export function strideWeights(phase) {
  if (!Number.isFinite(phase)) return null;
  const table = shapes.weights;
  const at = (phase - Math.floor(phase)) * table.length;
  const lo = Math.floor(at);
  const a = table[lo], b = table[(lo + 1) % table.length];
  return a.map((value, i) => value + (b[i] - value) * (at - lo));
}

export function blendStride(from, to, t) {
  if (!from && !to) return null;
  if (t >= 1) return to;
  if (t <= 0) return from;
  return (to ?? from).map((_, i) => (from?.[i] ?? 0) * (1-t) + (to?.[i] ?? 0) * t);
}

// Resolve only the authored material points. The same relative displacements
// are applied before the armature in Blender, so the paw carries its correction.
export function bindStrideSkin(geometry) {
  const vertices = decode64(shapes.indices, Uint16Array);
  const basis = shapes.shapes.map(s => decode64(s, Float32Array));
  const output = new Float32Array(geometry.attributes.position.count * 3);
  const patch = new Uint8Array(output.length / 3);
  for (const v of vertices) patch[v] = 1;
  const faces = geometry.index.array, triangles = [];
  for (let i=0; i<faces.length; i+=3) {
    const a=faces[i], b=faces[i+1], c=faces[i+2];
    if (patch[a] || patch[b] || patch[c]) triangles.push(a*3,b*3,c*3);
  }
  const indices = Uint32Array.from(triangles);
  const sums = new Float32Array(output.length);
  const influence = new Float32Array(patch.length);
  return {
    offsets(weights) {
      if (!weights) return null;
      for (let i=0; i<vertices.length; i++) {
        const v=vertices[i], j=i*3;
        let x=0,y=0,z=0;
        for (let k=0; k<weights.length; k++) {
          const shape=basis[k], w=weights[k];
          x+=w*shape[j]; y+=w*shape[j+1]; z+=w*shape[j+2];
        }
        output[v*3]=x; output[v*3+1]=y; output[v*3+2]=z;
        // Taper into the existing shading at the patch boundary and when
        // playback is interrupted in the middle of a stride.
        influence[v] = Math.min(1, Math.hypot(x,y,z) / .0015);
      }
      return output;
    },
    normals() {
      const position = geometry.attributes.position.array, normal = geometry.attributes.normal.array;
      sums.fill(0);
      for (let i=0; i<indices.length; i+=3) {
        const a=indices[i], b=indices[i+1], c=indices[i+2];
        const ux=position[b]-position[a], uy=position[b+1]-position[a+1], uz=position[b+2]-position[a+2];
        const vx=position[c]-position[a], vy=position[c+1]-position[a+1], vz=position[c+2]-position[a+2];
        const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
        for (let j=i; j<i+3; j++) {
          const o=indices[j]; sums[o]+=nx; sums[o+1]+=ny; sums[o+2]+=nz;
        }
      }
      for (const v of vertices) {
        const w=influence[v];
        if (!w) continue;
        const j=v*3, n=Math.hypot(sums[j],sums[j+1],sums[j+2]);
        if (n<1e-12) continue;
        for(let axis=0;axis<3;axis++) normal[j+axis] += w*(sums[j+axis]/n-normal[j+axis]);
      }
    }
  };
}
