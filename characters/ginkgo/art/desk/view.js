import {MathUtils,Vector3} from 'three'

const target=new Vector3(.105,.51,-.23)
const elevation=MathUtils.degToRad(6)
const eye=new Vector3(0,3*Math.sin(elevation),3*Math.cos(elevation)).add(target)
const restingHalf=.66

// Both grips start at the seated framing. Widen it continuously as the spine unfolds.
export function frameDesk(camera,group,extension=0,height=0){
  const half=restingHalf+.183*extension+.07*height
  // The lift spring moves before the hanging spine fully extends. Track the
  // head through this first impulse as well as through sustained sideways sway.
  const rise=.274*extension+.97*height
  camera.position.copy(eye)
  camera.lookAt(target)
  camera.position.y+=rise
  camera.top=half;camera.bottom=-half;camera.right=half*704/535;camera.left=-camera.right
  camera.updateProjectionMatrix();camera.updateMatrixWorld()

  // Scale about the camera target so every point of the desk keeps its screen pixel.
  const scale=half/restingHalf
  group.scale.setScalar(scale)
  group.position.copy(target).multiplyScalar(1-scale)
  group.position.y+=rise
}
