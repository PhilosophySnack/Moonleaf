import manifest from './manifest.json' with {type:'json'}
import {eyeStyleFor} from '../../packages/engine/src/settings.ts'

export const ginkgoEyeStyle=style=>eyeStyleFor(manifest,style)
