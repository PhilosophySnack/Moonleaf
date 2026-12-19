import { fileURLToPath } from 'node:url'
const dir=(s)=>fileURLToPath(new URL('../'+s,import.meta.url))
export const alias={
 '@contracts':dir('packages/contracts/src'),
 '@engine':dir('packages/engine/src'),
 '@renderer':dir('packages/renderer-three/src'),
 '@ui':dir('packages/ui/src'),
 '@desktop':dir('apps/desktop'),
 '@characters':dir('characters'),
 '@assets':dir('assets'),
}
