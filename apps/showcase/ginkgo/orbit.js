import {OrthographicCamera,Vector3,MathUtils} from 'three'

// Each pane has its own camera. The two cameras read the same angles and
// retain the framing of the active animation (including the pickup lift).
export function orbitCamera(angles){
  const camera=new OrthographicCamera()
  const target=new Vector3(),forward=new Vector3()
  function update(base,action){
    camera.copy(base)
    if(angles.yaw===0&&angles.pitch===null)return
    const desk=action==='idle'||action==='touch'||action==='pickup'
    const distance=desk?3:Math.hypot(.38,2.79)
    base.getWorldDirection(forward)
    target.copy(base.position).addScaledVector(forward,distance)
    const natural=Math.asin(-forward.y)
    const pitch=angles.pitch===null?natural:MathUtils.degToRad(angles.pitch)
    const yaw=MathUtils.degToRad(angles.yaw)
    // YXZ keeps the horizon stable all the way to a vertical view.
    camera.rotation.set(-pitch,yaw,0,'YXZ')
    camera.position.set(0,0,distance).applyQuaternion(camera.quaternion).add(target)
    // Leave room for the keyboard and tail when depth projects onto the screen.
    const tilt=Math.abs(Math.sin(pitch)-Math.sin(natural))
    const sideMargin=action==='belly'?.20:.055
    camera.zoom=base.zoom/(1+.36*tilt+sideMargin*Math.abs(Math.sin(yaw)))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  return {camera,update}
}
