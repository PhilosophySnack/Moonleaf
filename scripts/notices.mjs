import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

// Keep the installed runtime notices with the app, including transitive UI dependencies.
export function writeNotices(output) {
  const records=[]
  const append=(name,file)=>records.push(name+'\n'+readFileSync(file,'utf8').trim())
  const lock=JSON.parse(readFileSync('package-lock.json','utf8'))
  for(const [dir,info] of Object.entries(lock.packages)) {
    if(!dir.startsWith('node_modules/')||info.link||info.dev&&dir!=='node_modules/tailwindcss')continue
    const name=dir.split('node_modules/').at(-1)
    const file=readdirSync(dir).find(file=>/^licen[cs]e(\.|$)/i.test(file))
    if(!file)throw Error('Missing dependency notice for '+name)
    append(name+' '+info.version,join(dir,file))
  }
  append('Goop UI component styles','apps/desktop/renderer/components/GoopUI.LICENSE.txt')
  append('Holo Card Studio','packages/ui/src/holo-foil.LICENSE.txt')
  append('ANATOMY','characters/ginkgo/art/desk/ANATOMY-LICENSE.txt')
  writeFileSync(output,records.join('\n\n--------------------------------------------------\n\n')+'\n')
}
