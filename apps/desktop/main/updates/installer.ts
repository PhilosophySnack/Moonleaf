import { app } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { copyFile, lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, rmdir, statfs, writeFile } from 'node:fs/promises'
import diskFS from 'original-fs'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { productName } from '../../../../package.json'
import { key } from './publisher.json'
import { download, type Release, UpdateFailure } from './release.ts'
import { stagePattern, type InstallPlan } from './swap.ts'

const run = promisify(execFile)
const mac = process.platform==='darwin'
const executable = mac ? path.join('Contents','MacOS',productName) : productName+'.exe'
const root = mac ? path.resolve(path.dirname(process.execPath),'../..') : path.dirname(process.execPath)
const parent = path.dirname(root)
const resources = mac ? 'Contents/Resources' : 'resources'
const runtimeFiles=['icudtl.dat','snapshot_blob.bin','v8_context_snapshot.bin']

async function checkFolder(folder:string) {
  if ((await lstat(folder)).isSymbolicLink()) throw new UpdateFailure('permission')
  if (mac) return
  const marker='moonleaf-files.json'
  const managed = new Set<string>(JSON.parse(await readFile(path.join(folder,marker),'utf8')))
  managed.add(marker)
  managed.add('debug.log')
  // The archive marker records physical files. Electron's virtual ASAR entries are not separate files.
  const files = await diskFS.promises.readdir(folder,{recursive:true,withFileTypes:true})
  if (!files.every(f=>!f.isSymbolicLink() && managed.has(path.relative(folder,path.join(f.parentPath,f.name))))) {
    throw new UpdateFailure('permission')
  }
}

async function prepare(stage:string, version:string) {
  const archive = path.join(stage,'update.zip')
  const next = path.join(stage,'next')
  if (mac) {
    await run('/usr/bin/ditto',['-x','-k',archive,stage],{timeout:120000})
    const bundle=path.join(stage,productName+'.app')
    await run('/usr/bin/codesign',['--verify','--strict','--deep',bundle])
    try {
      await run('/usr/sbin/spctl',['--assess','--type','execute',bundle],{timeout:60000})
    } catch { throw new UpdateFailure('macTrust') }
    await rename(bundle,next)
  } else {
    await mkdir(next)
    await run(path.join(process.env.SystemRoot!,'System32','tar.exe'),['-xf',archive,'-C',next],
      {windowsHide:true,timeout:120000})
  }
  await checkFolder(next)
  const folder=path.join(next,resources,'app')
  const pkg=JSON.parse(await readFile(path.join(folder,'package.json'),'utf8'))
  if (pkg.name!=='moonleaf' || pkg.version!==version || pkg.main!=='dist/electron/main.cjs') {
    throw new UpdateFailure('invalid')
  }
  for (const file of [path.join(next,executable),path.join(folder,pkg.main),path.join(folder,'dist/renderer/index.html')]) {
    if (!(await lstat(file)).isFile()) throw new UpdateFailure('invalid')
  }
  await rm(archive)
}

async function arm(stage:string, version:string) {
  // A running Windows executable cannot be moved reliably. macOS maps the original inode.
  const runtime = mac ? process.execPath : path.join(stage,'updater.exe')
  if (!mac) {
    await copyFile(process.execPath,runtime)
    await Promise.all(runtimeFiles.map(file=>copyFile(path.join(root,file),path.join(stage,file))))
  }
  const script=path.join(stage,'install.cjs')
  await copyFile(path.join(__dirname,'install.cjs'),script)
  const plan:InstallPlan={stage,version,root,executable,parent:process.pid,
    profile:app.getPath('userData'),customProfile:app.commandLine.hasSwitch('user-data-dir')}
  const child=spawn(runtime,[script],{
    cwd:stage,detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],
    env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}
  })
  try {
    await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Updater timeout')),15000)
      child.once('error',error=>{clearTimeout(timer);reject(error)})
      child.once('exit',()=>{clearTimeout(timer);reject(Error('Updater unavailable'))})
      child.once('message',msg=>{clearTimeout(timer);if(msg==='armed')resolve();else reject(Error('Updater failed'))})
      child.once('spawn',()=>child.send(plan))
    })
    child.disconnect()
    child.unref()
  } catch (error) {
    child.kill()
    throw error
  }
}

export async function install(release:Release,signal:AbortSignal,progress:(n:number)=>void,preparing:()=>void) {
  if (!app.isPackaged) throw new UpdateFailure('dev')
  const profileRelative=path.relative(root,app.getPath('userData'))
  if (path.relative(path.join(root,executable),process.execPath)!=='' || root===parent || (mac && !root.endsWith('.app')) ||
      path.relative(root,await realpath(root))!=='' ||
      (!path.isAbsolute(profileRelative) && !profileRelative.startsWith('..'+path.sep))) {
    throw new UpdateFailure('permission')
  }
  await checkFolder(root)
  const disk = await statfs(parent)
  if (disk.bavail*disk.bsize < release.size*4+350*1024*1024) throw new UpdateFailure('space')
  const stage=await mkdtemp(path.join(parent,'.moonleaf-'))
  let armed=false
  try {
    await download(release,path.join(stage,'update.zip'),key,signal,progress)
    signal.throwIfAborted()
    preparing()
    await prepare(stage,release.version)
    // A download may run for minutes. Check again before committing to the swap.
    await checkFolder(root)
    signal.throwIfAborted()
    await arm(stage,release.version)
    armed=true
  } finally {
    if (!armed) await diskFS.promises.rm(stage,{recursive:true,force:true,maxRetries:4})
  }
}

// A new version only commits after the settings renderer has mounted and stayed responsive.
export function confirmLaunch(healthy:()=>boolean) {
  const id=process.env.MOONLEAF_TRIAL
  if (!app.isPackaged || !id || !stagePattern.test(id)) return
  const stage=path.join(parent,id)
  if (!existsSync(path.join(stage,'armed'))) return
  let attempts=0
  const cleanup=setInterval(async ()=>{
    if (++attempts>90) clearInterval(cleanup)
    if (!existsSync(path.join(stage,'finished'))) return
    clearInterval(cleanup)
    try {
      for (const file of ['updater.exe',...runtimeFiles,'debug.log','install.cjs','preferences.json','armed','healthy','finished']) {
        await rm(path.join(stage,file),{force:true,maxRetries:5})
      }
      await rmdir(stage)
    } catch { /* Leave any unexpected entries untouched. */ }
  },2000)
  if (process.env.MOONLEAF_RESULT!==app.getVersion()) return
  setTimeout(async ()=>{
    if (!healthy()) return
    try {
      await writeFile(path.join(stage,'healthy'),'1',{flag:'wx'})
    } catch { /* The supervisor restores the previous version on timeout. */ }
  },3500)
}
