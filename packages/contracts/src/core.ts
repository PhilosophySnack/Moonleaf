export type Language = 'zh' | 'en'
export const bookCloseStyles = ['star', 'chain', 'brooch'] as const
export type BookCloseStyle = typeof bookCloseStyles[number]
export const catLoadingStyles = ['paws', 'moon', 'circle'] as const
export type CatLoadingStyle = typeof catLoadingStyles[number]
export type Localized = Record<Language,string>
export type Edge = 'left' | 'right' | 'top' | 'bottom'
export type Point = { x:number; y:number }
export type Box = Point & { width:number; height:number }
export type Position = [number,number]
export type PetInfo = {id:string; cat:string; number:number}
export type PetRenderState = 'loading' | 'arriving' | 'ready' | 'error'
export type PetStatus = 'visible' | 'loading' | 'hidden' | 'fullscreen' | 'error'
export interface Roster { activeId: string|null; pets: (PetInfo & {status:PetStatus})[] }
export interface HostContext {
  focus:'unknown'|'secure'|'clear'|'permission'
  fullscreen:boolean
  buttons:number
  access?:'ready'|'off'|'permission'
}
export interface Settings {
  cat:string
  mode:string
  scale:number
  desktopInput:boolean
  typingStyle:string
  deskFinish:string
  eyeStyle:string
  followEyes:boolean
  keyboard:string
  uiVolume:number
  petVolume:number
  language:Language
  bookCloseStyle:BookCloseStyle
  catLoadingStyle:CatLoadingStyle
  onTop:boolean
  avoidFullscreen:boolean
  autoStart:boolean
}
export type PartControl = {label:string; options:string[]}
export interface CatManifest {
  id:string
  name:Localized
  order:number
  modes:string[]
  defaultMode?:string
  baseScale?:number
  /** Extra transparent space above and below the logical desktop frame, as a fraction of its height. */
  verticalPadding?:number
  edgePeek?:boolean
  gaze?:boolean
  inputModes?:string[]
  eyeStyles?:string[]
  actions:Record<string,string[]>
  typingStyles?:Record<string,string[]>
  deskFinishes?:Record<string,string[]>
  partControls?:Record<string,PartControl[]>
  actionHints?:Record<string,Localized>
  labels?:Record<string,Localized>
  deskModel?:{file:string;idle?:string;privacy?:string;keyboard?:object;mouse?:object}
}
export type PointerState=Point & {buttons:number;u?:number;v?:number}
export type PointerInput=PointerState & {type:'pointer';desk?:PointerState|null;moved?:boolean;systemActive?:boolean}
export type KeyInput={type:'key';code:string;down:boolean}
export type InputEvent =
  | KeyInput | PointerInput
  | {type:'caps'; codes:string[]}
  | {type:'reset'|'padReset'}
  | {type:'action'; id:string}
  | {type:'edge'; side:Edge|null;offsetX?:number}
  | {type:'carry';phase:'start'|'move'|'end';dx?:number;dy?:number}
  | {type:'privacy';value:boolean}
export type FrameEdge = KeyInput | {type:'buttons';pointer:PointerState}
export interface FrameInput {
  skin:string
  keys:Set<string>
  pointer:PointerState
  deskPointer:PointerState|null
  transitions:FrameEdge[]
  generation:number
  private:boolean
  mouseIntent:boolean
  mouseActive:boolean
  userActive:boolean
  idleElapsed:number
  typingStyle:string
  deskFinish:string
  eyeStyle:string
  followEyes:boolean
  volume:number
  playing?:boolean
  seek?:boolean
}
export type GestureKind='hover'|'down'|'up'|'leave'|'tap'|'cancel'
export interface CharacterSession {
  frame(dt:number,state:FrameInput): void
  dispose(): void
  action?(id:string): void
  pointer?(kind:GestureKind,event:{clientX:number;clientY:number}): void
  drag?(phase:'start'|'move'|'end',dx?:number,dy?:number): void
  dock?(edge: Edge|null): void
}
