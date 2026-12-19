import { createHash, verify } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import type { UpdateInfo } from '../../../../packages/contracts/src/updates.ts'

const repo = 'PhilosophySnack/Moonleaf'
export const feed = 'https://api.github.com/repos/' + repo + '/releases/latest'
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/
const targets = ['Windows-x64','macOS-arm64','macOS-x64']
export type Failure = NonNullable<UpdateInfo['error']>
export class UpdateFailure extends Error {
  constructor(code:Failure) { super(code) }
}

export function newer(version:string, current:string) {
  if (!versionPattern.test(version) || !versionPattern.test(current)) return false
  const base = current.split('.').map(Number)
  for (const [i,n] of version.split('.').map(Number).entries()) {
    if (n !== base[i]) return n > base[i]
  }
  return false
}

// Build URLs from the pinned repository and strictly parsed tag, never from notes or IPC.
export function parseRelease(data:any, current:string, target:string) {
  if (data?.draft !== false || data.prerelease !== false || typeof data.tag_name !== 'string') {
    throw new UpdateFailure('invalid')
  }
  const tag:string = data.tag_name
  const version = tag.replace(/^v/, '')
  if (!versionPattern.test(version)) throw new UpdateFailure('invalid')
  if (!newer(version,current)) return null
  if (!targets.includes(target)) throw new UpdateFailure('unsupported')
  const name = 'Moonleaf-' + version + '-' + target + '.zip'
  const assets:any[] = Array.isArray(data.assets) ? data.assets : []
  const archive = assets.find(a => a?.state === 'uploaded' && a.name === name)
  const sig = assets.find(a => a?.state === 'uploaded' && a.name === name + '.sig')
  if (!archive || !sig) throw new UpdateFailure('unavailable')
  const {size,digest} = archive
  if (!Number.isSafeInteger(size) || size < 1 || size > 1024**3 ||
      typeof digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(digest) || sig.size !== 64) {
    throw new UpdateFailure('invalid')
  }
  const url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + name
  const notes = typeof data.body === 'string' ? data.body.trim().slice(0,6000) : ''
  return {version,notes,name,url,size:size as number,sha256:digest.slice(7) as string}
}
export type Release = NonNullable<ReturnType<typeof parseRelease>>

async function request(url:string, signal:AbortSignal) {
  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(url, {
      signal, redirect:'manual', credentials:'omit', headers:{
        'User-Agent':'Moonleaf-Desktop', Accept:url === feed ? 'application/vnd.github+json' : 'application/octet-stream'
      }
    })
    if (response.status === 200 && response.body) return response.body
    await response.body?.cancel()
    if (response.status === 404) throw new UpdateFailure('unavailable')
    const location = response.headers.get('location')
    if (!location || url === feed || ![301,302,303,307,308].includes(response.status)) break
    const next = new URL(location, url)
    if (next.protocol !== 'https:' || next.port || next.username || next.password ||
        !['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(next.hostname)) {
      throw new UpdateFailure('invalid')
    }
    url = next.href
  }
  throw new UpdateFailure('network')
}

async function bounded(url:string, limit:number, signal:AbortSignal) {
  const body = await request(url,AbortSignal.any([signal,AbortSignal.timeout(15000)]))
  const parts:Uint8Array[] = []
  let length = 0
  for await (const chunk of body) {
    if ((length += chunk.length) > limit) throw new UpdateFailure('invalid')
    parts.push(chunk)
  }
  return Buffer.concat(parts)
}

export async function latest(current:string, target:string, signal:AbortSignal) {
  const data = await bounded(feed,1024*1024,signal)
  return parseRelease(JSON.parse(data.toString('utf8')),current,target)
}

export function checkSignature(release:Release, signature:Uint8Array, publicKey:string) {
  const message = Buffer.from([release.name,release.size,release.sha256].join('\n'))
  if (!verify(null,message,publicKey,signature)) throw new UpdateFailure('invalid')
}

export async function download(release:Release, file:string, key:string, signal:AbortSignal, progress:(n:number)=>void) {
  // Authenticate platform, version, size and digest before downloading a large archive.
  checkSignature(release,await bounded(release.url+'.sig',64,signal),key)
  const timeout = new AbortController()
  let timer: NodeJS.Timeout
  function reset() {
    clearTimeout(timer)
    timer = setTimeout(()=>timeout.abort(),45000)
  }
  const abort = AbortSignal.any([signal,timeout.signal])
  const hash = createHash('sha256')
  let bytes = 0, last = 0
  reset()
  try {
    const body = await request(release.url,abort)
    async function* chunks() {
      for await (const part of body) {
        reset()
        bytes += part.length
        if (bytes > release.size) throw new UpdateFailure('invalid')
        hash.update(part)
        const percent = Math.floor(bytes*100/release.size)
        if (percent > last) progress(last = percent)
        yield part
      }
    }
    await pipeline(chunks(),createWriteStream(file,{flags:'wx',mode:0o600}),{signal:abort})
    if (bytes !== release.size || hash.digest('hex') !== release.sha256) throw new UpdateFailure('invalid')
  } finally {
    clearTimeout(timer!)
  }
}
