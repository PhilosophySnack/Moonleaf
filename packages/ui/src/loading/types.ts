import type {Brush} from '../silver'
import type {CatLoadingStyle} from '../../../contracts/src/core'

export const exitSeconds = .9
export type Playback =
  | {type:'start'; canvas:OffscreenCanvas; cat:CatId; reduced:boolean}
  | {type:'style'; style:CatLoadingStyle}
  | {type:'finish'}

export type CatId = 'ginkgo' | 'huangyue'
export interface LoadingFrame {
  time: number
  exit: number
  cat: CatId
  light: boolean
}

// The caller restores the context after every 320 × 240 logical frame.
export type PaintLoader = (ctx: Brush, frame: LoadingFrame) => void
