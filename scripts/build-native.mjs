import {mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
const out = path.resolve('.local/native')
mkdirSync(out,{recursive:true})
if (process.platform === 'win32') {
  const fx = path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319')
  const refs=['WindowsBase','UIAutomationClient','UIAutomationTypes'].map(n=>'/reference:'+path.join(fx,'WPF',n+'.dll'))
  execFileSync(path.join(fx,'csc.exe'),['/nologo','/utf8output','/optimize+','/target:exe','/out:'+path.join(out,'context.exe'),...refs,"/reference:System.Windows.Forms.dll",path.resolve('apps/desktop/native','Context.cs')],{stdio:'inherit'})
} else if (process.platform === 'darwin') {
  // Keep the helper compatible with Electron instead of targeting the build host's OS.
  const cpu = {arm64:'arm64', x64:'x86_64'}[process.arch]
  if (!cpu) throw Error('Unsupported Mac architecture: '+process.arch)
  execFileSync('xcrun',['swiftc','-target',cpu+'-apple-macosx13.0','-O','apps/desktop/native/Context.swift','-o',path.join(out,'context')],{stdio:'inherit'})
} else throw Error('Supported desktop hosts: Windows and macOS.')
