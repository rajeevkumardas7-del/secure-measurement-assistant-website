import {activity, stage, work, complete} from './valuation.mjs'

// One versioned record per work. Compare inside the write transaction so an
// older tab cannot overwrite a more recent valuation on the same device.
let opened
function library(){
  if(!opened)opened=new Promise((resolve,reject)=>{
    const req=indexedDB.open('secure-emb-online',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('works',{keyPath:'id'})
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
  return opened
}
export async function list(){
  const db=await library()
  return new Promise((resolve,reject)=>{
    const req=db.transaction('works').objectStore('works').getAll()
    req.onsuccess=()=>resolve(req.result.sort((a,b)=>b.saved-a.saved))
    req.onerror=()=>reject(req.error)
  })
}
export async function save(w,remove=false){
  const db=await library()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('works','readwrite')
    const store=tx.objectStore('works'), req=store.get(w.id)
    const revision=(w.revision||0)+1
    const saved=Date.now()
    req.onsuccess=()=>{
      if((req.result?.revision||0)!==revision-1){
        reject(Error('This work changed in another tab. Download a backup before reopening the latest copy.'))
        tx.abort()
        return
      }
      if(remove)store.delete(w.id)
      else store.put({...w,revision,saved})
    }
    tx.onabort=()=>reject(Error('Browser storage is unavailable or full. Download a backup to keep your changes.'))
    tx.oncomplete=()=>{Object.assign(w,{revision,saved});resolve()}
  })
}
export function example(){
  const w={...work(),sample:true,name:'Community hall · Sample work',code:'DEMO/2026/04',block:'Bilaigarh',gp:'Begpali',gram:'Kachonda'}
  const add=(code,name,unit,total,rate,un,semi,skill,values)=>{
    const a={...activity(),code,name,unit,total,rate,un,semi,skill,noMaterials:true,source:'Sample'}
    a.estimate=[{description:'Full estimate',values,verified:true,printed:total}]
    w.items.push(a)
    return a
  }
  const clearing=add('79.01.01','Site clearance and cutting grass','sqm','60','3.3696','3.24','0','0',['1','10','6','',''])
  const earth=add('79.03.01b','Earthwork in bulk','cum','32','208.10','200.10','0','0',['1','8','4','1',''])
  const slab=add('79.04.13b','Cement concrete in foundation and plinth','cum','5.31','5342','570','239.60','31.20',['1','17.7','2','0.15',''])
  clearing.extra='0.1296'
  earth.extra='8'
  slab.extra='1605.6263'
  slab.noMaterials=false
  slab.recipe=[{code:'0367',factor:'0.22'},{code:'0982',factor:'0.47'},{code:'0295',factor:'0.24'},{code:'0293',factor:'0.65'}]
  w.materials=[['0367','Portland cement','tonne','1.1682','6627.88'],['0982','Coarse sand','cum','2.4957','448.67'],['0295','Stone aggregate, 20 mm','cum','1.2744','1313.33'],['0293','Stone aggregate, 40 mm','cum','3.4515','1149.4']].map(([code,name,unit,total,rate])=>({code,name,unit,total,rate,prev:'0'}))
  Object.assign(w.stage,{date:'2026-09-30',mb:'12',page:'1',roll:'101, 102',from:'2026-09-22',to:'2026-09-29',days:'8',wage:'300',paid:'2055',semiPaid:'0',skillPaid:'0',materialPaid:'0'})
  clearing.site=[['1','5','6','','']]
  earth.site=[['1','5','2','1','']]
  complete(w)
  w.stage={...stage(),date:'2026-10-08',mb:'12',page:'2',roll:'103',days:'14',wage:'300',from:'2026-10-01',to:'2026-10-07',paid:'0',semiPaid:'0',skillPaid:'0',materialPaid:'0'}
  slab.site=[['8','1.2','1.2','0.15',''],['1','23.2','0.3','0.1','']]
  return w
}
