// Sign the final ZIP bytes on the publisher's Windows workstation, including Mac builds.
// The private key is protected by Windows DPAPI and never sent to CI.
import {createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import path from 'node:path'

const publicFile='apps/desktop/main/updates/publisher.json'
const secret='.local/signing/moonleaf.dpapi'
function protect(input,operation){
  const command='Add-Type -AssemblyName System.Security; $ErrorActionPreference="Stop"; '+
    '$b=[Convert]::FromBase64String([Console]::ReadLine()); '+
    '[Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::'+operation+'($b,$null,"CurrentUser")))'
  const pwsh=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  return Buffer.from(execFileSync(pwsh,['-NoProfile','-NonInteractive','-Command',command],
    {input:input.toString('base64')+'\n',windowsHide:true,encoding:'utf8'}),'base64')
}
if(process.platform!=='win32')throw Error('Sign on the Windows publisher workstation')
const args=process.argv.slice(2)
if(args.length===1 && args[0]==='--init'){
  if(existsSync(publicFile)||existsSync(secret))throw Error('An update identity already exists')
  mkdirSync(path.dirname(secret),{recursive:true})
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const raw=privateKey.export({format:'der',type:'pkcs8'})
  const encrypted=protect(raw,'Protect')
  if(!encrypted.length||!protect(encrypted,'Unprotect').equals(raw))throw Error('Key protection failed')
  writeFileSync(secret,encrypted,{flag:'wx'})
  writeFileSync(publicFile,JSON.stringify({key:publicKey.export({format:'pem',type:'spki'})},null,2)+'\n',{flag:'wx'})
  console.log('Created publisher verification key')
}else{
  if(!args.length)throw Error('Pass the release ZIP paths')
  const key=createPrivateKey({key:protect(readFileSync(secret),'Unprotect'),format:'der',type:'pkcs8'})
  if(createPublicKey(key).export({format:'pem',type:'spki'})!==JSON.parse(readFileSync(publicFile,'utf8')).key)throw Error('Wrong publisher')
  for(const file of args){
    const name=path.basename(file)
    if(!/^Moonleaf-\d+\.\d+\.\d+-(Windows-x64|macOS-(arm64|x64))\.zip$/.test(name))throw Error('Unexpected package name')
    const hash=createHash('sha256')
    for await(const part of createReadStream(file))hash.update(part)
    const message=Buffer.from([name,statSync(file).size,hash.digest('hex')].join('\n'))
    writeFileSync(file+'.sig',sign(null,message,key))
    console.log(name+'.sig')
  }
}
