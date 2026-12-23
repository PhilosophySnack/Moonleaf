import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {sceneStore} from '../apps/desktop/main/scenes/store.ts'

const digest=data=>createHash('sha256').update(data).digest('hex')
const idle=()=>{}
const signal=()=>new AbortController().signal

function fixture(t) {
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'moonleaf-scene-'))
  t.after(()=>fs.rmSync(base,{recursive:true,force:true,maxRetries:3}))
  const dir=path.join(base,'scene-packs')
  const files={'index.html':'<h1>Room</h1>','assets/notes.txt':'Winter'}
  fs.mkdirSync(path.join(base,'Room','assets'),{recursive:true})
  for(const [name,data] of Object.entries(files))fs.writeFileSync(path.join(base,'Room',name),data)
  const archive=path.join(base,'room.zip')
  const tar=process.platform==='win32'?path.join(process.env.SystemRoot,'System32','tar.exe'):'/usr/bin/tar'
  const args=process.platform==='linux'?['-cf']:['-a','-cf']
  execFileSync(tar,[...args,archive,'-C',base,'Room'],{windowsHide:true})
  const bytes=fs.readFileSync(archive)
  const pack={
    id:'winter',archive:'room.zip',bytes:bytes.length,sha256:digest(bytes),
    expanded:Object.values(files).join('').length,
    hashes:Object.fromEntries(Object.entries(files).map(([name,data])=>[name,digest(data)]))
  }
  return {dir,pack,archive,bytes,store:sceneStore(dir,pack)}
}

test('scenes install independently and can be removed and reinstalled without touching saves or source',async t=>{
  const {dir,pack,archive,bytes,store}=fixture(t)
  const save=path.join(dir,'..','preferences.json')
  fs.writeFileSync(save,'saved')
  const second=sceneStore(dir,{...pack,id:'spring'})
  const progress=[]
  await store.install(archive,signal(),n=>progress.push(n))
  assert.equal(progress.at(-1),99)
  await second.install(archive,signal(),idle)
  const restarted=sceneStore(dir,pack)
  assert.equal(await restarted.available(),true)
  await assert.rejects(restarted.install(archive,signal(),idle),/busy/)
  assert.equal(String(await restarted.read('assets/notes.txt')),'Winter')
  await assert.rejects(restarted.read('../preferences.json'),/unsafe/)
  await restarted.remove()
  assert.equal(await store.available(),false)
  assert.equal(String(await second.read('index.html')),'<h1>Room</h1>')
  assert.deepEqual(fs.readFileSync(archive),bytes)
  assert.equal(fs.readFileSync(save,'utf8'),'saved')
  await store.install(archive,signal(),idle)
  assert.equal(await restarted.available(),true)
})

test('an unknown file blocks deletion before any scene files are removed',async t=>{
  const {dir,archive,store}=fixture(t)
  await store.install(archive,signal(),idle)
  const extra=path.join(dir,'winter','assets','my-file.txt')
  fs.writeFileSync(extra,'personal')
  await assert.rejects(store.remove(),/unsafe/)
  assert.equal(fs.readFileSync(extra,'utf8'),'personal')
  assert.equal(String(await store.read('assets/notes.txt')),'Winter')
  fs.writeFileSync(path.join(dir,'winter','index.html'),'unexpected')
  await assert.rejects(store.read('index.html'),/integrity/)
})

test('wrong package, invalid file hash and cancellation leave no installed or staging files',async t=>{
  const {dir,pack,archive,store}=fixture(t)
  const wrong=sceneStore(dir,{...pack,sha256:digest('wrong')})
  await assert.rejects(wrong.install(archive,signal(),idle),/integrity/)
  const corrupted=sceneStore(dir,{...pack,hashes:{...pack.hashes,'index.html':digest('wrong')}})
  await assert.rejects(corrupted.install(archive,signal(),idle),/integrity/)
  const interrupt=new AbortController()
  await assert.rejects(store.install(archive,interrupt.signal,n=>{if(n>65)interrupt.abort()}),{name:'AbortError'})
  assert.deepEqual(fs.readdirSync(dir),[])
  assert.throws(()=>sceneStore(dir,{...pack,id:'../escape'}),/unsafe/)
  assert.throws(()=>sceneStore(dir,{...pack,hashes:{...pack.hashes,'../save':'x'}}),/unsafe/)
})

test('release downloads require a configured source and validate redirects and archive content offline',async t=>{
  const {dir,pack,bytes,store}=fixture(t)
  const remote=sceneStore(dir,{...pack,tag:'example'})
  const urls=[]
  let redirect='https://example.org/room.zip'
  t.mock.method(globalThis,'fetch',async url=>{
    urls.push(String(url))
    return url.hostname==='github.com'?Response.redirect(redirect):new Response(bytes)
  })
  await assert.rejects(store.install(undefined,signal(),idle),/source/)
  assert.equal(urls.length,0)
  await assert.rejects(remote.install(undefined,signal(),idle),/source/)
  assert.equal(urls.length,1)
  redirect='https://release-assets.githubusercontent.com/room.zip'
  await remote.install(undefined,signal(),idle)
  assert.equal(urls.at(-1),redirect)
  assert.equal(await remote.available(),true)
})

function singleFile(t){
  const old=fixture(t)
  const base=path.dirname(old.dir)
  const entry=Buffer.concat([Buffer.from('<meta charset="windows-1252">'),Buffer.from([0x80,0x9c,0xfe])])
  fs.writeFileSync(path.join(base,'index.html'),entry)
  const archive=path.join(base,'Winter-Browser.zip')
  const tar=process.platform==='win32'?path.join(process.env.SystemRoot,'System32','tar.exe'):'/usr/bin/tar'
  execFileSync(tar,[...(process.platform==='linux'?[]:['-a']),'-cf',archive,'-C',base,'index.html'],{windowsHide:true})
  const bytes=fs.readFileSync(archive)
  const pack={id:'winter',archive:'Winter-Browser.zip',flat:true,bytes:bytes.length,expanded:entry.length,
    sha256:digest(bytes),hashes:{'index.html':digest(entry)}}
  return {old,entry,archive,pack,current:sceneStore(old.dir,pack,old.pack),root:path.join(old.dir,'winter')}
}

test('one-file ZIP keeps its root entry and single-byte audio intact',async t=>{
  const {current,entry,archive,root}=singleFile(t)
  assert.equal(await current.status(),'absent')
  await current.install(archive,signal(),idle)
  assert.equal(await current.status(),'installed')
  assert.deepEqual(fs.readdirSync(root),['index.html'])
  assert.deepEqual(await current.read('index.html'),entry)
  fs.writeFileSync(path.join(root,'index.html'),'damaged')
  assert.equal(await current.status(),'damaged')
  await assert.rejects(current.read('index.html'),/integrity/)
  await current.remove()
  assert.equal(await current.status(),'absent')
})

test('trial lounge upgrades only on request and after the new package is verified',async t=>{
  const {old,current,entry,archive,root}=singleFile(t)
  await old.store.install(old.archive,signal(),idle)
  const message=path.join(old.dir,'..','letter')
  fs.writeFileSync(message,'saved in separate storage')
  assert.equal(await current.status(),'previous')
  await assert.rejects(current.install(archive,signal(),idle),/busy/)
  await assert.rejects(current.install(old.archive,signal(),idle,true),/integrity/)
  const controller=new AbortController()
  await assert.rejects(current.install(archive,controller.signal,n=>{if(n===99)controller.abort()},true),{name:'AbortError'})
  assert.equal(String(await old.store.read('assets/notes.txt')),'Winter')
  const other=path.join(root,'personal')
  fs.writeFileSync(other,'keep me')
  await assert.rejects(current.install(archive,signal(),idle,true),/unsafe/)
  assert.equal(fs.readFileSync(other,'utf8'),'keep me')
  fs.unlinkSync(other)
  fs.writeFileSync(path.join(root,'assets/notes.txt'),'edited')
  await assert.rejects(current.install(archive,signal(),idle,true),/integrity/)
  assert.equal(fs.readFileSync(path.join(root,'assets/notes.txt'),'utf8'),'edited')
  fs.writeFileSync(path.join(root,'assets/notes.txt'),'Winter')
  await current.install(archive,signal(),idle,true)
  assert.deepEqual(await current.read('index.html'),entry)
  assert.deepEqual(fs.readdirSync(root),['index.html'])
  assert.deepEqual(fs.readdirSync(old.dir),['winter'])
  assert.equal(fs.readFileSync(message,'utf8'),'saved in separate storage')
})

test('an interrupted swap recovers only a verified trial installation',async t=>{
  const {old,current,root}=singleFile(t)
  await old.store.install(old.archive,signal(),idle)
  fs.renameSync(root,path.join(old.dir,'.previous-winter'))
  assert.equal(await current.status(),'previous')
  assert.equal(String(await old.store.read('assets/notes.txt')),'Winter')
  await current.remove()
  assert.equal(await current.status(),'absent')
})

test('a completed swap retires only an intact, known previous pack',async t=>{
  const {old,current,archive,root}=singleFile(t)
  await current.install(archive,signal(),idle)
  const saved=path.join(old.dir,'.previous-winter')
  const seed=()=>{
    fs.mkdirSync(path.join(saved,'assets'),{recursive:true})
    fs.writeFileSync(path.join(saved,'index.html'),'<h1>Room</h1>')
    fs.writeFileSync(path.join(saved,'assets/notes.txt'),'Winter')
  }
  seed()
  assert.equal(await current.status(),'installed')
  assert(!fs.existsSync(saved))
  seed()
  fs.writeFileSync(path.join(saved,'extra'),'user')
  assert.equal(await current.status(),'installed')
  assert.equal(fs.readFileSync(path.join(saved,'extra'),'utf8'),'user')
  assert.deepEqual(fs.readdirSync(root),['index.html'])
})
