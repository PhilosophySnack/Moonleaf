export type * from './host.ts'
export type * from './scenes.ts'
export type * from './updates.ts'
export type * from './core.ts'
import type {CatManifest,CharacterSession} from './core.ts'

export interface Character extends CatManifest {
  portrait?:string
  load():Promise<{mount(canvas:HTMLCanvasElement,mode:string): Promise<CharacterSession>}>
}
