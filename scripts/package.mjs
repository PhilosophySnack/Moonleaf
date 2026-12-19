import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {writeNotices} from './notices.mjs'
const require=createRequire(import.meta.url)
const runtime=path.dirname(require.resolve('electron/package.json'))
// Resolving electron also fetches its pinned runtime on a fresh installation.
const executable=require('electron')
const {productName:name,version}=require('../package.json')
const mac=process.platform==='darwin'
if(!mac && process.platform!=='win32')throw Error('Build on Windows or macOS.')
const target=path.resolve('release',process.platform+'-'+process.arch)
fs.mkdirSync(target,{recursive:true})
const preferred=path.join(target,name+'-'+version)
// Choose a fresh destination before copying. Windows may temporarily lock
// newly copied executables, so avoid renaming the enclosing directory.
const folder=fs.existsSync(preferred)?fs.mkdtempSync(preferred+'-'):preferred
if(folder===preferred)fs.mkdirSync(folder)
let resources
if(mac){
  const bundle=path.join(folder,name+'.app')
  execFileSync('ditto',[path.resolve(path.dirname(executable),'../..'),bundle])
  const plist=path.join(bundle,'Contents/Info.plist')
  fs.renameSync(path.join(bundle,'Contents/MacOS',path.basename(executable)),path.join(bundle,'Contents/MacOS',name))
  for(const [key,value] of Object.entries({
    CFBundleExecutable:name,CFBundleName:name,CFBundleDisplayName:name,
    CFBundleIdentifier:'studio.ginkgo.desktoppet',
    CFBundleVersion:version,CFBundleShortVersionString:version,CFBundleIconFile:'Moonleaf.icns'
  })){
    execFileSync('/usr/bin/plutil',['-replace',key,'-string',value,plist])
  }
  resources=path.join(bundle,'Contents/Resources')
  const icons=path.resolve('.local','Moonleaf.iconset')
  fs.mkdirSync(icons,{recursive:true})
  for(const size of [16,32,128,256,512]){
    for(const scale of [1,2]){
      const pixels=String(size*scale)
      const dest=path.join(icons,'icon_'+size+'x'+size+(scale===2?'@2x':'')+'.png')
      execFileSync('/usr/bin/sips',['-z',pixels,pixels,'apps/desktop/moonleaf.png','--out',dest])
    }
  }
  execFileSync('/usr/bin/iconutil',['-c','icns',icons,'-o',path.join(resources,'Moonleaf.icns')])
}else{
  await fs.promises.cp(path.join(runtime,'dist'),folder,{
    recursive:true,filter:source=>path.basename(source)!=='default_app.asar'
  })
  fs.renameSync(path.join(folder,'electron.exe'),path.join(folder,name+'.exe'))
  resources=path.join(folder,'resources')
}
const app=path.join(resources,'app')
fs.mkdirSync(app,{recursive:true})
fs.copyFileSync('package.json',path.join(app,'package.json'))
fs.copyFileSync('LICENSE',mac?path.join(app,'LICENSE'):path.join(folder,'Moonleaf-LICENSE.txt'))
writeNotices(path.join(app,'THIRD-PARTY-NOTICES.txt'))
for(const part of ['renderer','electron']){
  await fs.promises.cp(path.join('dist',part),path.join(app,'dist',part),{recursive:true})
}
const icons=path.join(app,'apps','desktop')
fs.mkdirSync(icons,{recursive:true})
for(const file of ['moonleaf.png','moonleaf.ico','tray.png'])fs.copyFileSync(path.join('apps','desktop',file),path.join(icons,file))
for(const entry of fs.readdirSync('characters',{withFileTypes:true})){
  if(!entry.isDirectory())continue
  const dest=path.join(app,'characters',entry.name)
  fs.mkdirSync(dest,{recursive:true})
  fs.copyFileSync(path.join('characters',entry.name,'manifest.json'),path.join(dest,'manifest.json'))
}
const helper=mac?'context':'context.exe'
fs.mkdirSync(path.join(resources,'native'),{recursive:true})
fs.copyFileSync(path.join('.local','native',helper),path.join(resources,'native',helper))
if(mac){
  const bundle=path.join(folder,name+'.app')
  execFileSync('codesign',['--force','--sign','-',path.join(resources,'native',helper)],{stdio:'inherit'})
  execFileSync('codesign',['--force','--deep','--sign','-',bundle],{stdio:'inherit'})
  execFileSync('codesign',['--verify','--deep','--strict',bundle],{stdio:'inherit'})
}else{
  // Only a dedicated Moonleaf folder may be replaced. Detect files added by the user.
  const files=fs.readdirSync(folder,{recursive:true})
  fs.writeFileSync(path.join(folder,'moonleaf-files.json'),JSON.stringify(files))
  const archive=path.join(target,'Moonleaf-'+version+'-Windows-'+process.arch+'.zip')
  const output=fs.existsSync(archive)?path.join(folder+'-zip',path.basename(archive)):archive
  fs.mkdirSync(path.dirname(output),{recursive:true})
  execFileSync(path.join(process.env.SystemRoot,'System32','tar.exe'),
    ['-a','--options','zip:hdrcharset=UTF-8','-cf',output,'-C',folder,'.'])
  console.log(output)
}
console.log(path.join(folder,name+(mac?'.app':'.exe')))
