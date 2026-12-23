import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, rmdir, statfs } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import type { SceneIssue } from '../../../../packages/contracts/src/scenes.ts'

export interface ScenePack {
  id: string
  archive: string
  sha256: string
  bytes: number
  expanded: number
  hashes: Record<string,string>
  // Optional release tag in the official repository, pinned together with the archive hash.
  tag?: string
  flat?: boolean
}
export class SceneError extends Error {
  constructor(issue: SceneIssue) { super(issue) }
}

async function directory(folder: string) {
  const info = await lstat(folder).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (info && (!info.isDirectory() || info.isSymbolicLink())) throw new SceneError('unsafe')
  return !!info
}

async function download(pack: ScenePack, signal: AbortSignal) {
  if (!pack.tag) throw new SceneError('source')
  let url = new URL('https://github.com/PhilosophySnack/Moonleaf/releases/download/' +
    encodeURIComponent(pack.tag) + '/' + encodeURIComponent(pack.archive))
  for (let n=0; n<4; n++) {
    const response = await fetch(url, {signal, redirect:'manual', credentials:'omit',
      headers:{'User-Agent':'Moonleaf-Desktop', Accept:'application/octet-stream'}})
    if (response.status === 200 && response.body) return response.body
    await response.body?.cancel()
    const next = response.headers.get('location')
    if (!next || ![301,302,303,307,308].includes(response.status)) break
    url = new URL(next,url)
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(url.hostname)) break
  }
  throw new SceneError('source')
}

// The trial build used a directory of assets. Only the pinned files of that
// build may be retired, after the replacement has passed all checks.
function layout({hashes}:Pick<ScenePack,'hashes'>) {
  if(!Object.hasOwn(hashes,'index.html')) throw new SceneError('unsafe')
  const files = new Set(Object.keys(hashes))
  const folders = new Set<string>()
  for (const name of files) {
    if (name.includes('\\') || name.includes(':') || name.split('/').some(part=>!part || part==='.' || part==='..')) {
      throw new SceneError('unsafe')
    }
    for (let dir=path.posix.dirname(name);dir!=='.';dir=path.posix.dirname(dir)) folders.add(dir)
  }
  // Walk only known directories. A user-added item or link blocks removal.
  async function inspect(folder: string, prefix=''): Promise<number> {
    let count=0
    for (const entry of await readdir(folder,{withFileTypes:true})) {
      const name=prefix+entry.name
      if (entry.isSymbolicLink()) throw new SceneError('unsafe')
      if (entry.isFile() && files.has(name)) count++
      else if (entry.isDirectory() && folders.has(name)) {
        count+=await inspect(path.join(folder,entry.name),name+'/')
      } else throw new SceneError('unsafe')
    }
    return count
  }
  async function verified(folder: string, name: string) {
    if (!files.has(name)) throw new SceneError('unsafe')
    const file=path.join(folder,name)
    if (!(await lstat(file)).isFile()) throw new SceneError('unsafe')
    const data=await readFile(file)
    if (createHash('sha256').update(data).digest('hex') !== hashes[name]) throw new SceneError('integrity')
    return data
  }
  async function check(folder:string, signal?:AbortSignal, progress?:(n:number)=>void) {
    if(!await directory(folder) || await inspect(folder)!==files.size)throw new SceneError('integrity')
    let done=0
    for(const name of files){
      signal?.throwIfAborted()
      await verified(folder,name)
      progress?.(65+Math.floor(++done*34/files.size))
    }
  }
  async function clear(folder:string) {
    if(!await directory(folder))return
    await inspect(folder)
    for(const name of files)await rm(path.join(folder,name),{force:true})
    for(const dir of [...folders].sort((a,b)=>b.length-a.length)){
      const target=path.join(folder,dir)
      if(await directory(target))await rmdir(target)
    }
    await rmdir(folder)
  }
  return {files,check,clear,verified}
}

export function sceneStore(parent: string, pack: ScenePack, prior?:Pick<ScenePack,'hashes'>) {
  if(!/^[a-z][a-z0-9-]*$/.test(pack.id))throw new SceneError('unsafe')
  const root=path.join(parent,pack.id)
  const backup=path.join(parent,'.previous-'+pack.id)
  const current=layout(pack), old=prior&&layout(prior)
  const available = async () => await directory(parent) && await directory(root)
  async function status(){
    if(!await directory(parent))return 'absent'
    // An interrupted swap can leave the verified prior installation here.
    if(old && !await directory(root) && await directory(backup)){
      await old.check(backup)
      await rename(backup,root)
    }
    if(!await directory(root))return 'absent'
    const file=path.join(root,'index.html')
    const entry=await lstat(file).catch((e:NodeJS.ErrnoException)=>{
      if(e.code!=='ENOENT')throw e
    })
    if(!entry)return 'damaged'
    if(!entry.isFile())throw new SceneError('unsafe')
    const digest=createHash('sha256')
    for await(const chunk of createReadStream(file))digest.update(chunk)
    const hash=digest.digest('hex')
    if(hash===pack.hashes['index.html']){
      // Resume cleanup if the new directory was committed just before a quit.
      // A foreign or partially modified backup must never block a valid scene.
      if(old && await directory(backup).catch(()=>false)){
        try{
          await old.check(backup)
          await old.clear(backup)
        }catch{ /* Leave unrecognised files untouched. */ }
      }
      return 'installed'
    }
    if(hash===prior?.hashes['index.html'])return 'previous'
    return 'damaged'
  }
  async function install(source: string | undefined, signal: AbortSignal, progress: (percent:number)=>void, replace=false) {
    signal.throwIfAborted()
    const before=await status()
    if(before!=='absent' && !(replace && old && before==='previous'))throw new SceneError('busy')
    await mkdir(parent,{recursive:true})
    const {bavail,bsize}=await statfs(parent)
    if (bavail*bsize < pack.bytes+pack.expanded+8*1024*1024) throw new SceneError('space')
    const stage=await mkdtemp(path.join(parent,'.install-'+pack.id+'-'))
    const zip=path.join(stage,'pack.zip'), contents=path.join(stage,'files')
    try {
      const timeout=AbortSignal.any([signal,AbortSignal.timeout(15*60*1000)])
      const stream=source ? createReadStream(source) : await download(pack,timeout).catch(()=>{ throw new SceneError('source') })
      const digest=createHash('sha256')
      let written=0
      async function* copy() {
        for await (const chunk of stream) {
          written+=chunk.length
          if(written>pack.bytes)throw new SceneError('integrity')
          digest.update(chunk)
          progress(Math.floor(written*65/pack.bytes))
          yield chunk
        }
      }
      await pipeline(copy(),createWriteStream(zip,{flags:'wx'}),{signal:timeout})
      if(written!==pack.bytes || digest.digest('hex')!==pack.sha256)throw new SceneError('integrity')
      // Only the exact, trusted distribution is ever passed to the extractor.
      await mkdir(contents)
      const tar=process.platform==='win32' ? path.join(process.env.SystemRoot!,'System32','tar.exe') : '/usr/bin/tar'
      const strip=pack.flat ? [] : ['--strip-components','1']
      await promisify(execFile)(tar,['-xf',zip,...strip,'-C',contents],{
        windowsHide:true,timeout:180000,signal:timeout
      })
      signal.throwIfAborted()
      await current.check(contents,signal,progress)
      signal.throwIfAborted()
      if(old && before==='previous'){
        if(await directory(backup))throw new SceneError('unsafe')
        await old.check(root,signal)
        signal.throwIfAborted()
        await rename(root,backup)
        try { await rename(contents,root) }
        catch(e){await rename(backup,root);throw e}
        // Never put the old directory inside the recursively cleaned staging area.
        await old.clear(backup)
      }else{
        if(await available())throw new SceneError('busy')
        await rename(contents,root)
      }
    } finally {
      await rm(stage,{force:true,recursive:true,maxRetries:3})
    }
  }
  async function remove() {
    if(!await available())return
    if(old && await status()==='previous'){
      await old.check(root)
      await old.clear(root)
    }else await current.clear(root)
  }
  return {
    install,remove,available,status,
    async read(name:string) {
      if(!await available() || !current.files.has(name))throw new SceneError('unsafe')
      for(let dir=path.posix.dirname(name);dir!=='.';dir=path.posix.dirname(dir)){
        if(!await directory(path.join(root,dir)))throw new SceneError('unsafe')
      }
      return current.verified(root,name)
    }
  }
}
