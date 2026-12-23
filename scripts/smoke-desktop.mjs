// Launch the packaged application with a temporary profile and no global input.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {_electron} from 'playwright-core'

const {version,productName}=JSON.parse(fs.readFileSync('package.json','utf8'))
fs.mkdirSync('.local',{recursive:true})
const profile=fs.mkdtempSync(path.resolve('.local','packaged-test-'))
fs.writeFileSync(path.join(profile,'updates.json'),JSON.stringify({automatic:false}))
const names=['ginkgo','huangyue']
const exe=path.resolve(process.argv[2])
const cats=names.map((cat,i)=>({id:'check-'+cat,cat,number:1,position:[30+330*i,50]}))
fs.writeFileSync(path.join(profile,'preferences.json'),JSON.stringify({
  version:4,settings:{desktopInput:false,avoidFullscreen:false,uiVolume:0,petVolume:0},pets:cats
}))
async function check(software=false){
  // The disposable CI process loads only the packaged pet://local application.
  // These switches must never be set in the distributed desktop app.
  const flags=software?['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader']:[]
  const app=await _electron.launch({
    executablePath:exe, args:['--user-data-dir='+profile,'--no-first-run',...flags],timeout:90000
  })
  try {
    function monitor(page){
      page.on('pageerror',err=>console.error('Page exception:',err.message.slice(0,300)))
      page.on('crash',()=>console.error('Window crashed:',page.url()))
    }
    app.windows().forEach(monitor)
    app.on('window',monitor)
    const info=await app.evaluate(({app})=>({
      packaged:app.isPackaged,version:app.getVersion(),dir:app.getPath('userData'),arch:process.arch
    }))
    assert.equal(info.packaged,true)
    assert.equal(info.version,version)
    assert.equal(info.arch,process.env.APP_ARCH??process.arch)
    assert.equal(fs.realpathSync(info.dir),fs.realpathSync(profile))
    console.log(productName,version,process.platform,info.arch,software?'software GPU':'default GPU')
    // The first translated launch can take over three minutes on a hosted Mac.
    const translated=process.platform==='darwin' && process.arch==='arm64' && info.arch==='x64'
    const deadline=Date.now()+(translated?300000:180000)
    let panelChecked=false, added=false, last=''
    while(Date.now()<deadline){
      const views=app.windows()
      const panel=views.find(p=>p.url().endsWith('view=panel'))
      const pets=views.filter(p=>p.url().endsWith('view=pet'))
      // The desktop starts with Huangyue alone, even with two pets in the fixture.
      if(panel && !added && pets.length===1){
        await panel.locator('[data-cat-picker]:visible').first().waitFor({timeout:90000})
        const ids=await panel.evaluate(async()=>(await window.petHost.init()).roster.pets.map(p=>p.cat))
        assert.deepEqual(ids,['huangyue'])
        await panel.evaluate(()=>window.petHost.roster('add','ginkgo'))
        added=true
        continue
      }
      if(panel && pets.length===names.length){
        if(!panelChecked){
          await panel.locator('[data-cat-picker]:visible').first().waitFor({timeout:90000})
          console.log('Settings panel ready.')
          // macOS suspends animation frames when a small pet window is
          // completely covered by the settings window on a small display.
          await app.evaluate(({BrowserWindow})=>{
            const windows=BrowserWindow.getAllWindows()
            windows.find(w=>w.webContents.getURL().endsWith('view=panel')).hide()
            for(const w of windows.filter(w=>w.webContents.getURL().endsWith('view=pet')))w.moveTop()
          })
          panelChecked=true
        }
        const states=await Promise.all(pets.map(p=>p.evaluate(()=>({
          cat:document.querySelector('.pet-stage > canvas')?.getAttribute('aria-label'),
          state:document.querySelector('.pet-stage')?.dataset.state,
          visibility:document.visibilityState
        }))))
        const {roster}=await panel.evaluate(()=>window.petHost.init())
        assert.deepEqual(roster.pets.map(p=>p.cat).sort(),names)
        const stamp=JSON.stringify({states,status:roster.pets.map(p=>p.status)})
        if(last!==stamp){ console.log(stamp); last=stamp }
        if(states.some(s=>s.state==='error')){
          const supported=await Promise.all(pets.map(p=>p.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))))
          if(process.env.GITHUB_ACTIONS==='true' && supported.every(s=>!s))return false
          throw Error('Cat renderer failed. WebGL 2 support: '+supported.join(', '))
        }
        if(states.every(s=>s.state==='ready' && s.visibility==='visible') && roster.pets.every(p=>p.status==='visible')){
          console.log('Panel and both cat windows rendered visible frames.')
          return true
        }
      }
      await delay(500)
    }
    throw Error('The panel and both cats did not become visible in time')
  } finally {
    await app.close()
  }
}
if(!await check()){
  console.log('No WebGL 2 context. Testing with software rendering on this runner only.')
  if(!await check(true)){
    if(process.platform!=='darwin' || process.arch!=='x64' || !process.env.GITHUB_OUTPUT){
      throw Error('No WebGL 2 context on this machine')
    }
    console.log('Intel runner has no WebGL 2. The separate Rosetta render test is required.')
    fs.appendFileSync(process.env.GITHUB_OUTPUT,'needs_rosetta=true\n')
  }
}
