import type { PetHost } from './packages/contracts/src/host.ts'
declare global {
  interface Window { petHost?: PetHost }
  const __MODEL_BYTES__: [number,number]
}
