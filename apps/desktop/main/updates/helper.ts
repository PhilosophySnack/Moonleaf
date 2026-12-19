// Runs in an isolated copy of the installed runtime, outside the directory being swapped.
import { guardPlan, swap, waitForExit, type InstallPlan } from './swap.ts'
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

// Treat .asar files as files even when running this helper under Electron's Node runtime.
process.noAsar=true
process.once('message',async (plan:InstallPlan)=>{
  try {
    await guardPlan(plan)
    process.send?.('armed')
    await waitForExit(plan.parent)
    const installed = await swap(plan)
    // Only touch this transaction's owned tree. Leave a stranded backup intact on errors.
    await rm(path.join(plan.stage,installed?'previous':'next'),{recursive:true,force:true,maxRetries:6})
    await writeFile(path.join(plan.stage,'finished'),'1')
  } catch {
    process.exitCode=1
  } finally {
    if (process.connected) process.disconnect()
  }
})
