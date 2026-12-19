import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {bindAssetDesk} from './asset-desk.js'

// Ginkgo's custom renderer owns these sources. Including them here ships both copies.
const scenes=import.meta.glob(['/characters/*/art/*.glb','!/characters/ginkgo/art/ginkgo-face-*.glb'],{query:'?url&no-inline',import:'default'})
export async function mount(canvas,manifest){
  const config=manifest.deskModel
  const file=scenes['/characters/'+manifest.id+'/art/'+config.file]
  if(!file)throw Error('Missing character scene: '+manifest.id+'/'+config.file)
  const {scene:model,animations}=await new GLTFLoader().loadAsync(await file())
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true})
  renderer.setSize(704,535,false);renderer.setClearColor(0,0)
  const scene=new THREE.Scene()
  scene.add(model,new THREE.HemisphereLight(0xffffff,0xd4cad2,1.7))
  const sun=new THREE.DirectionalLight(0xfff3e6,2)
  sun.position.set(-2,3,4);scene.add(sun)
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3())
  const tilt=THREE.MathUtils.degToRad(config.elevation??6),aspect=704/535
  const half=Math.max((size.y*Math.cos(tilt)+size.z*Math.sin(tilt))/2,size.x/(2*aspect),.001)*1.1
  const distance=size.length()*2+1
  const camera=new THREE.OrthographicCamera(-half*aspect,half*aspect,half,-half,.001,3*distance)
  camera.position.set(0,Math.sin(tilt)*distance,Math.cos(tilt)*distance).add(center);camera.lookAt(center)
  const desk=bindAssetDesk(model,animations,config)
  return {action:desk.action,frame(dt,state){desk.frame(dt,state);renderer.render(scene,camera)},dispose(){
    desk.dispose()
    const materials=new Set(),textures=new Set()
    model.traverse(node=>{
      node.geometry?.dispose();node.skeleton?.dispose()
      if(node.material)for(const m of [node.material].flat())materials.add(m)
    })
    for(const m of materials){for(const value of Object.values(m))if(value?.isTexture)textures.add(value);m.dispose()}
    for(const t of textures)t.dispose()
    renderer.dispose();renderer.forceContextLoss()
  }}
}
