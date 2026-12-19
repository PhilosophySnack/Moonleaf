import fs from 'node:fs'
import type { UpdateInfo, UpdateAction } from '../../../../packages/contracts/src/updates.ts'
import { latest, parseRelease, UpdateFailure, type Failure, type Release } from './release.ts'

const day=24*60*60*1000
interface Dependencies {
  file:string
  current:string
  target:string
  packaged:boolean
  result?:string
  publish:(info:UpdateInfo)=>void
  install:(release:Release,signal:AbortSignal,progress:(n:number)=>void,preparing:()=>void)=>Promise<void>
  quit:()=>void
  lookup?:typeof latest
}
interface RecordData {
  automatic?:boolean
  checked?:number
  skipped?:string
  seen?:string
  mailed?:string
  later?:number
  cache?:unknown
}

function load(file:string):RecordData {
  try {
    const value=JSON.parse(fs.readFileSync(file,'utf8'))
    if (value && typeof value==='object' && !Array.isArray(value)) return value
  } catch { /* First launch or a damaged cache. */ }
  return {}
}
function failure(e:unknown, fallback:Failure):Failure {
  if (e instanceof UpdateFailure) return e.message as Failure
  const code=(e as NodeJS.ErrnoException)?.code
  if (code==='ENOSPC') return 'space'
  if (['EACCES','EPERM','EROFS'].includes(code??'')) return 'permission'
  return fallback
}

export function createUpdates(deps:Dependencies) {
  const {current,target,file}=deps
  const data=load(file)
  let release:Release|null=null
  try { release=parseRelease(data.cache,current,target) } catch { data.cache=undefined }
  let state:UpdateInfo={current,automatic:data.automatic!==false,unread:false,phase:'idle'}
  let work:AbortController|undefined
  let stopped=false
  let timer:NodeJS.Timeout|undefined

  function save() {
    try {
      fs.writeFileSync(file+'.tmp',JSON.stringify(data))
      fs.renameSync(file+'.tmp',file)
    } catch { /* An unwritable profile must not take down the desktop. */ }
  }
  function publish(patch:Partial<UpdateInfo>) {
    state={...state,...patch}
    if (!stopped) deps.publish(state)
  }
  function available(item:Release,manual=false) {
    const {version,notes,size}=item
    if (!manual && data.skipped===version) return
    const unread=data.seen!==version && !manual
    if (data.seen!==version || manual) data.later=undefined
    if (manual) data.seen=version
    publish({phase:'available',release:{version,notes,size},unread,error:undefined,deferred:!!data.later})
  }
  if (deps.result==='rollback') state.phase='rollback'
  else if (deps.result===current) state.phase='installed'
  else if (release) available(release)

  async function check(manual:boolean) {
    if (work || stopped || state.phase==='restarting') return
    if (!manual && (!deps.packaged || !state.automatic)) return
    const now=Date.now()
    if (!manual && data.checked && now>=data.checked && now-data.checked<day) return
    data.checked=now
    save()
    const previous=state.phase
    if (manual) publish({phase:'checking',error:undefined})
    work=new AbortController()
    try {
      const result=await (deps.lookup??latest)(current,target,work.signal)
      if (stopped || work.signal.aborted || (!manual && !state.automatic)) return
      release=result
      if (result) {
        // Never restore arbitrary download URLs from a writable profile.
        const {version,url,name,notes,size,sha256}=result
        data.cache={tag_name:url.split('/').at(-2),body:notes,draft:false,prerelease:false,assets:[
          {name,state:'uploaded',size,digest:'sha256:'+sha256},{name:name+'.sig',state:'uploaded',size:64}
        ]}
        if (manual || data.skipped!==version) available(result,manual)
        else publish({phase:'idle',release:undefined,unread:false})
      } else {
        data.cache=undefined
        publish({phase:'latest',release:undefined,unread:false,error:undefined})
      }
      save()
    } catch (e) {
      if (manual) publish({phase:previous,error:failure(e,'network')})
    } finally { work=undefined }
  }

  async function apply(item:Release) {
    if (!deps.packaged) return publish({error:'dev'})
    work=new AbortController()
    data.later=undefined
    data.seen=item.version
    save()
    publish({phase:'downloading',progress:0,unread:false,error:undefined,deferred:false})
    try {
      await deps.install(item,work.signal,n=>publish({progress:n}),()=>publish({phase:'preparing'}))
      publish({phase:'restarting'})
      deps.quit()
    } catch (e) {
      const error=work.signal.aborted ? undefined : failure(e,state.phase==='preparing'?'install':'network')
      publish({phase:'available',progress:undefined,error})
    } finally { work=undefined }
  }

  function action(id:UpdateAction) {
    if (stopped || state.phase==='restarting') return
    if (id==='autoOn' || id==='autoOff') {
      data.automatic=id==='autoOn'
      publish({automatic:data.automatic})
      save()
      if (data.automatic) void check(false)
      return
    }
    if (id==='cancel' && state.phase==='downloading') work?.abort()
    if (id==='check') return check(true)
    if (!release || state.phase!=='available') return
    if (id==='install' && !work) return apply(release)
    if (id!=='skip' && id!=='later' && id!=='read') return
    data.seen=release.version
    if (id==='skip') {
      data.skipped=release.version
      data.later=undefined
      publish({phase:'idle',release:undefined,unread:false,error:undefined})
    } else {
      if (id==='later') {
        data.later=Date.now()+day
        data.skipped=undefined
        data.mailed=undefined
      }
      publish({unread:false,deferred:!!data.later})
    }
    save()
  }

  function tick() {
    if (data.later && Date.now()>=data.later && release && state.phase==='available') {
      data.later=undefined
      data.seen=undefined
      publish({unread:true,deferred:false})
      save()
    }
    void check(false)
  }
  return {
    get state(){return state},
    start(){
      timer=setTimeout(()=>{tick();timer=setInterval(tick,60000)},8000)
    },
    stop(){stopped=true; clearTimeout(timer); work?.abort()},
    get letterDue(){return state.unread && state.phase==='available' && data.mailed!==release?.version},
    sent(){data.mailed=release?.version;save()},
    action
  }
}
