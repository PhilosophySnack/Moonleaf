import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseRelease, newer, download, latest } from '../apps/desktop/main/updates/release.ts'
import { createUpdates } from '../apps/desktop/main/updates/controller.ts'
import { guardPlan,swap } from '../apps/desktop/main/updates/swap.ts'

const target='Windows-x64'
const sample=Buffer.from('demo')
const hash=createHash('sha256').update(sample).digest('hex')
const current='0.1.9'
function metadata(version='0.1.10',platform=target) {
  const name='Moonleaf-'+version+'-'+platform+'.zip'
  return {tag_name:'v'+version,body:'Hello',draft:false,prerelease:false,assets:[
    {state:'uploaded',name,size:sample.length,digest:'sha256:'+hash,browser_download_url:'https://invalid.example'},
    {state:'uploaded',name:name+'.sig',size:64}
  ]}
}
const item=parseRelease(metadata(),current,target)
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moonleaf-test-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('strict stable version order and exact platform selection on the pinned origin',()=>{
  assert(newer('0.1.10','0.1.9'))
  for(const v of ['0.1.8','0.1.9','0.1.10-beta','02.0.0','1.2.3/a'])assert(!newer(v,current))
  for(const p of [target,'macOS-arm64','macOS-x64']){
    const r=parseRelease(metadata('1.0.0',p),current,p)
    assert.equal(r.url,'https://github.com/PhilosophySnack/Moonleaf/releases/download/v1.0.0/Moonleaf-1.0.0-'+p+'.zip')
  }
  assert.equal(parseRelease(metadata(current),current,target),null)
  assert.throws(()=>parseRelease(metadata(),current,'macOS-arm64'))
  for(const patch of [{draft:true},{prerelease:true},{assets:[]},{tag_name:'v1.0.0/bad'}]){
    assert.throws(()=>parseRelease({...metadata(),...patch},current,target))
  }
})
test('download binds platform and digest to signature, refuses redirects off GitHub and tampering',async t=>{
  const dir=temp(t)
  const {publicKey,privateKey}=generateKeyPairSync('ed25519')
  const sig=sign(null,Buffer.from([item.name,item.size,item.sha256].join('\n')),privateKey)
  let payload=sample, redirect=false
  const request=t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/latest'))return Response.json(metadata())
    if(url.endsWith('.sig'))return new Response(sig)
    if(redirect)return Response.redirect('https://invalid.example/')
    return new Response(payload)
  })
  const signal=new AbortController().signal
  const load=(r,file)=>download(r,path.join(dir,file),publicKey,signal,()=>{})
  assert.deepEqual(await latest(current,target,signal),item)
  await load(item,'test.zip')
  assert.deepEqual(fs.readFileSync(path.join(dir,'test.zip')),sample)
  await assert.rejects(load({...item,name:'wrong'},'different.zip'),/invalid/)
  payload=Buffer.from('fake')
  await assert.rejects(load(item,'bad.zip'),/invalid/)
  redirect=true
  await assert.rejects(load(item,'redirect.zip'),/invalid/)
  assert(!request.mock.calls.some(c=>c.arguments[0].startsWith('https://invalid.example')))
})
function controller(t,override={}){
  const file=path.join(temp(t),'updates.json')
  const config={file,current,target,packaged:true,lookup:async()=>item,install:async()=>{},quit:()=>{},publish:()=>{},...override}
  const setup=()=>{const u=createUpdates(config);t.after(()=>u.stop());return u}
  return {setup,config}
}
test('automatic checks default to on for fresh and pre-update profiles and stay off only by choice',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:Date.now()})
  let count=0
  const {setup,config}=controller(t,{lookup:async()=>{count++;return item}})
  const fresh=setup()
  assert.equal(fresh.state.automatic,true)
  fs.writeFileSync(config.file,'{}')
  const upgraded=setup()
  assert.equal(upgraded.state.automatic,true)
  upgraded.start()
  t.mock.timers.tick(8000)
  await Promise.resolve()
  assert.equal(count,1)
  assert(upgraded.letterDue)
  upgraded.action('autoOff')
  upgraded.stop()
  const restarted=setup()
  assert.equal(restarted.state.automatic,false)
  restarted.start()
  t.mock.timers.tick(86401000)
  assert.equal(count,1)
  await restarted.action('check')
  assert.equal(count,2)
})
test('manual check ignores skipped version, a newer version gets exactly one letter across restarts',async t=>{
  let lookups=0, result=item
  const {setup}=controller(t,{lookup:async()=>{lookups++;return result}})
  const first=setup()
  await first.action('autoOn')
  assert(first.letterDue)
  first.sent()
  const second=setup()
  assert(!second.letterDue)
  assert(second.state.unread)
  await second.action('autoOn')
  assert.equal(lookups,1)
  await second.action('skip')
  const third=setup()
  assert(!third.state.release)
  await third.action('check')
  assert.equal(third.state.release.version,item.version)
  assert(!third.letterDue)
  result=parseRelease(metadata('0.1.11'),current,target)
  t.mock.timers.enable({apis:['Date'],now:Date.now()+86401000})
  await third.action('autoOn')
  assert(third.letterDue)
  await third.action('autoOff')
  assert.equal(setup().state.automatic,false)
})
test('automatic network failure stays silent, manual check reports it, no install action is inferred',async t=>{
  const {setup}=controller(t,{lookup:async()=>{throw Error('offline')}})
  const updates=setup()
  await updates.action('autoOn')
  assert.equal(updates.state.error,undefined)
  await updates.action('check')
  assert.equal(updates.state.error,'network')
  await updates.action('install')
  assert.equal(updates.state.phase,'idle')
})
test('one explicit install at a time, cancellation leaves the old app running',async t=>{
  let quits=0,calls=0
  const {setup}=controller(t,{quit:()=>quits++,install:(_r,signal)=>{
    calls++
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))
  }})
  const u=setup()
  await u.action('check')
  const op=u.action('install')
  await u.action('install')
  await u.action('cancel')
  await op
  assert.equal(u.state.phase,'available')
  assert.equal(quits,0)
  assert.equal(calls,1)
})
for(const fail of [false,true])test('directory swap and profile '+(fail?'rollback':'commit'),async t=>{
  const home=temp(t),root=path.join(home,'Moonleaf'),stage=fs.mkdtempSync(path.join(home,'.moonleaf-'))
  const next=path.join(stage,'next'),pref=path.join(home,'preferences.json')
  fs.mkdirSync(root);fs.mkdirSync(next)
  fs.writeFileSync(pref,'saved')
  fs.writeFileSync(path.join(root,'app'),'old')
  fs.writeFileSync(path.join(next,'app'),'new')
  const plan={stage,root,profile:home,executable:'app',parent:process.pid}
  await assert.rejects(guardPlan({...plan,stage:home}))
  await guardPlan(plan)
  const launches=[]
  const ok=await swap(plan,async(_,trial)=>{
    launches.push(fs.readFileSync(path.join(root,'app'),'utf8'))
    if(trial && fail){fs.writeFileSync(pref,'partial');throw Error('crash')}
  })
  assert.equal(ok,!fail)
  assert.deepEqual(launches,fail?['new','old']:['new'])
  assert.equal(fs.readFileSync(pref,'utf8'),'saved')
})
