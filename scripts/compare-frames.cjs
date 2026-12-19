// Run with Electron. Only the built renderer is loaded. No desktop hooks or real pet settings.
const {app,protocol,net,BrowserWindow}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
module.exports = function compare(id,capture,actions){
  fs.mkdirSync(path.resolve('.local'),{recursive:true})
  const sandbox=fs.mkdtempSync(path.resolve('.local/qa-'+id+'-'))
  app.setPath('userData',sandbox)
  app.setPath('sessionData',sandbox)
  protocol.registerSchemesAsPrivileged([{scheme:'pet',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}])
  app.on('window-all-closed',()=>{})

  const [before,after,mode]=process.argv.slice(2)
  const out=path.join(sandbox,'comparison.json')
  function log(line){fs.appendFileSync(path.join(sandbox,'progress.log'),line+'\n')}
  async function check(dir,tag,quick){
    const assets=path.join(dir,'assets'),files=fs.readdirSync(assets)
    const modulePath=files.find(f=>f.startsWith(id+'-')&&f.endsWith('.js'))
    assert.ok(modulePath,id+' entry not found')
    const w=new BrowserWindow({show:false,width:810,height:640,webPreferences:{sandbox:true,backgroundThrottling:false}})
    w.webContents.on('console-message',event=>{if(event.level==='error')log(event.message)})
    try{
      await w.loadURL('pet://'+tag+'/index.html')
      log(tag+' starting '+modulePath)
      const result=await w.webContents.executeJavaScript('('+capture.toString()+')('+JSON.stringify('pet://'+tag+'/assets/'+modulePath)+','+JSON.stringify(actions)+','+quick+','+(mode==='bench')+').catch(e=>({failure:e.stack||String(e)}))')
      if(result.failure)throw Error(result.failure)
      if(result.sheet)fs.writeFileSync(path.join(sandbox,tag+'.png'),Buffer.from(result.sheet.split(',')[1],'base64'))
      delete result.sheet
      log(tag+' '+result.mountMs+'ms, '+result.samples.length+' frames')
      return result
    }finally{w.destroy()}
  }
  app.whenReady().then(async()=>{
    assert.ok(before&&after,'Pass original and optimized build directories')
    const roots={original:path.resolve(before),optimized:path.resolve(after)}
    protocol.handle('pet',request=>{
      const url=new URL(request.url)
      const base=roots[url.host]
      if(typeof base!=='string')return new Response(null,{status:403})
      const file=path.resolve(base,'.'+decodeURIComponent(url.pathname))
      if(!file.startsWith(base+path.sep))return new Response(null,{status:403})
      if(url.pathname==='/index.html'){
        const html=fs.readFileSync(file,'utf8').replace(/<script[^>]*><\/script>/g,'')
        return new Response(html,{headers:{'Content-Type':'text/html'}})
      }
      return net.fetch(pathToFileURL(file).href)
    })
    const runs=[]
    for(let i=0;i<(mode==='quick'?6:mode==='bench'?2:1);i++){
      const results={},order=Object.entries(roots)
      for(const [tag,dir] of (i%2?order.reverse():order))results[tag]=await check(dir,tag,mode==='quick')
      runs.push(results)
      fs.writeFileSync(out,JSON.stringify(runs,null,2))
      if(mode!=='bench')assert.deepEqual(results.optimized.samples,results.original.samples)
    }
    log('PASS')
    console.log(id, 'PASS',out)
    app.exit(0)
  }).catch(error=>{log(error.stack||String(error));console.error(error);app.exit(1)})
}
