import { copyFile, rename, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { spawn } from 'node:child_process'

export interface InstallPlan {
  parent:number
  stage:string
  root:string
  profile:string
  customProfile:boolean
  executable:string
  version:string
}

export const stagePattern = /^\.moonleaf-[a-zA-Z0-9]{6}$/

// Windows can retain handles briefly while Electron's child processes shut down.
async function move(from:string,to:string) {
  for (let n=0;;n++) {
    try { await rename(from,to); return }
    catch (error) {
      if (n >= 50 || !['EBUSY','EPERM','EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
      await wait(200)
    }
  }
}

async function launch(plan:InstallPlan, trial:boolean) {
  const args = plan.customProfile ? ['--user-data-dir='+plan.profile] : []
  const env:NodeJS.ProcessEnv = {...process.env, MOONLEAF_TRIAL:path.basename(plan.stage),
    MOONLEAF_RESULT:trial ? plan.version : 'rollback'}
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawn(path.join(plan.root,plan.executable),args,{
    cwd:plan.root, stdio:'ignore', detached:true, env
  })
  await new Promise<void>((resolve,reject)=>{
    child.once('error',reject)
    child.once('spawn',resolve)
  })
  child.unref()
  if (!trial) return
  const ready = path.join(plan.stage,'healthy')
  const deadline = Date.now()+90000
  while (child.exitCode === null && child.signalCode === null && Date.now()<deadline) {
    if (existsSync(ready)) return
    await wait(200)
  }
  if (child.exitCode === null && child.signalCode === null) {
    child.kill()
    for (let i=0;i<50 && child.exitCode===null && child.signalCode===null;i++) await wait(100)
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
  }
  throw Error('Startup failed')
}

// All moves stay on the installation volume. Never delete the previous tree on a failed restore.
export async function swap(plan:InstallPlan, start=launch) {
  const {root,stage,profile} = plan
  const old = path.join(stage,'previous')
  const next = path.join(stage,'next')
  const prefs = path.join(profile,'preferences.json')
  const snapshot = path.join(stage,'preferences.json')
  let moved = false, replaced = false
  try {
    if (existsSync(prefs)) await copyFile(prefs,snapshot)
    await move(root,old)
    moved = true
    await move(next,root)
    replaced = true
    await start(plan,true)
  } catch {
    if (replaced) await move(root,next)
    if (moved) await move(old,root)
    if (replaced && existsSync(snapshot)) await copyFile(snapshot,prefs)
    await start(plan,false)
    return false
  }
  return true
}

export async function waitForExit(pid:number) {
  for (let i=0;i<300;i++) {
    try { process.kill(pid,0) } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return
      throw error
    }
    await wait(100)
  }
  throw Error('Old app still running')
}

export async function guardPlan(plan:InstallPlan) {
  const {root,stage,executable} = plan
  if (!stagePattern.test(path.basename(stage)) || path.dirname(stage)!==path.dirname(root) ||
      stage===root || !Number.isSafeInteger(plan.parent) || plan.parent<=0 ||
      path.isAbsolute(executable) || executable.includes('..')) throw Error('Bad staging location')
  for (const folder of [root,path.join(stage,'next')]) {
    if (!(await stat(path.join(folder,executable))).isFile()) throw Error('Missing executable')
  }
  await writeFile(path.join(stage,'armed'),'1',{flag:'wx'})
}
