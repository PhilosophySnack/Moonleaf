import { app, shell } from 'electron'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import { productName } from '../../../package.json'
import type { HostContext, Settings } from '../../../packages/contracts/src/core.ts'
import { inactiveContext, parseContext } from './native-context.ts'

const run = promisify(execFile)
export const win = process.platform === 'win32'
export const desktopResource = (file: string) => path.join(app.getAppPath(), 'apps', 'desktop', file)

function launchArgs() {
  return app.isPackaged ? [] : ['"' + app.getAppPath() + '"']
}

function launchOptions() {
  return win ? { path: process.execPath, args: launchArgs(), name: 'GinkgoDesktopPet' } : {}
}

export function login() {
  return app.getLoginItemSettings(launchOptions()).openAtLogin
}

export function setLogin(on: boolean) {
  app.setLoginItemSettings({ ...launchOptions(), openAtLogin: on })
  if (login() !== on) throw Error('login')
}

export function monitor(
  settings: Pick<Settings, 'desktopInput' | 'avoidFullscreen'>,
  receive: (context: HostContext, codes: string[]) => void
) {
  const dir = app.isPackaged ? path.join(process.resourcesPath, 'native') : path.join(app.getAppPath(), '.local', 'native')
  let active = true
  let child: ChildProcess
  let restart: NodeJS.Timeout | undefined
  let watchdog: NodeJS.Timeout | undefined

  function start() {
    // Password focus detection stays active even when input mirroring is disabled.
    const args = [String(process.pid), 'privacy']
    if (settings.desktopInput) args.push('mirror')
    if (settings.avoidFullscreen) args.push('fullscreen')
    const helper = spawn(path.join(dir, win ? 'context.exe' : 'context'), args, {
      stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true
    })
    child = helper
    const reader = createInterface({ input: helper.stdout })
    function reset() {
      clearTimeout(watchdog)
      watchdog = setTimeout(() => {
        receive(inactiveContext(), [])
        helper.kill()
      }, 6500)
    }

    reset()
    reader.on('line', line => {
      if (!active) return
      const packet = parseContext(line, process.platform)
      if (!packet) return
      reset()
      receive(packet.context, packet.codes)
    })
    // 'close' also follows spawn errors and is the single path for retrying.
    helper.on('error', () => {})
    helper.once('close', () => {
      reader.close()
      clearTimeout(watchdog)
      if (!active) return
      receive(inactiveContext(), [])
      restart = setTimeout(start, 3500)
    })
  }

  start()
  return () => {
    active = false
    clearTimeout(restart)
    clearTimeout(watchdog)
    child.kill()
  }
}

export async function shortcut() {
  const desk = app.getPath('desktop')
  if (win) {
    const file = path.join(desk, productName + '.lnk')
    if (fs.existsSync(file)) {
      const old = shell.readShortcutLink(file)
      if (old.target.toLowerCase() !== process.execPath.toLowerCase()) throw Error('exists')
    }
    if (!shell.writeShortcutLink(file, 'create', {
      target: process.execPath, args: launchArgs().join(' '), cwd: app.getAppPath(),
      description: productName, icon: desktopResource('moonleaf.ico'), iconIndex: 0
    })) throw Error('shortcut')
    return
  }
  if (!app.isPackaged) throw Error('package')
  const bundle = path.resolve(path.dirname(process.execPath), '../..')
  const link = path.join(desk, productName + '.app')
  if (fs.existsSync(link) && fs.realpathSync(link) === fs.realpathSync(bundle)) return
  try {
    fs.symlinkSync(bundle, link, 'dir')
  } catch (error) {
    throw Error(error instanceof Error && 'code' in error && error.code === 'EEXIST' ? 'exists' : 'shortcut')
  }
}

export async function elevate() {
  if (!win) throw Error('platform')
  const literal = (s: string) => "'" + s.replaceAll("'", "''") + "'"
  const args = launchArgs()
  const command = 'Start-Process -ErrorAction Stop -Verb RunAs -FilePath ' + literal(process.execPath)
    + (args.length ? ' -ArgumentList ' + literal(args.join(' ')) : '')
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true })
}
