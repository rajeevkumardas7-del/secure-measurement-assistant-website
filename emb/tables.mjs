import {D,blank,amount,totalOf,qty,money,fmtDate,prior,remaining,summary,valuation,materialBalance,fields,measure,materialRate,trades,bills,check,sum} from './valuation.mjs'

export const records=w=>[...w.history,...w.matches??[]].sort((a,b)=>b.date.localeCompare(a.date))
export const lumpLabel=l=>bills[l.bill]?bills[l.bill]+' bill':'Overall only'
const cost=(q,r)=>blank(q)?null:amount(q,r)
const subtotal=(rows,c)=>rows.some(r=>blank(r[c]))?null:sum(rows.map(r=>r[c])).toFixed(2)
const totals=(rows,indices,label='Total')=>rows[0]?.map((_,i)=>i===1?label:indices.includes(i)?subtotal(rows,i):'')||[]
const groupCols=['Total qty','Labour rate ₹','Labour amount ₹','Material rate ₹','Material amount ₹','Skilled rate ₹','Skilled amount ₹','Semi-skilled rate ₹','Semi-skilled amount ₹']
const item=['Item code','Item name','Unit']
const identity=a=>[a.code,a.name,a.unit]
const num=(n,start=0)=>Array.from({length:n},(_,i)=>i+start)
export const modeName=h=>h.imported?'Portal record':h.mode==='match'?'Matched previous work':'New quantity'
export const dateLabel=h=>fmtDate(h.date)+' · '+modeName(h)+(h.roll?' · Muster roll '+h.roll:'')
const component=(a,k)=>k==='mat'?materialRate(a):a[k]
function savedRate(r,k){
  if(k!=='mat')return r.rates?.[trades.indexOf(k)]
  if(!blank(r.matRate))return r.matRate
  if(r.rates)return materialRate({rate:r.rate,un:r.rates[0],semi:r.rates[1],skill:r.rates[2]})
  return null
}
function breakdown(a,lines,opening='0'){
  const unknown=blank(opening)
  if(!unknown&&D(opening).gt(0))lines=[...lines,{q:opening}]
  const q=unknown?null:sum(lines.map(r=>r.q)).toDecimalPlaces(8).toFixed()
  const values=[q]
  for(const k of ['un','mat','skill','semi']){
    const rates=lines.map(r=>r.rates?savedRate(r,k):component(a,k))
    // Use a recorded payment split when present. Round derived costs once per item.
    const parts=lines.map((r,i)=>r[k]??(blank(rates[i])?null:D(r.q).times(rates[i])))
    const total=unknown||parts.some(blank)?null:sum(parts).toFixed(2)
    const rate=!rates.length?component(a,k):rates.some(blank)?null:rates.every(n=>D(n).eq(rates[0]))?rates[0]:'Varies'
    values.push(rate,total)
  }
  return values
}
function previous(w,grouped){
  const labels=[],byDate=new Map()
  for(const h of w.history){
    const day=grouped?h.date:'all'
    if(!byDate.has(day))byDate.set(day,[])
    byDate.get(day).push(h)
  }
  if(!grouped&&!byDate.size)byDate.set('all',[])
  for(const day of [...byDate.keys()].sort()){
    const entries=byDate.get(day)
    const rolls=[...new Set(entries.map(h=>h.roll||('Book '+(h.mb||'—')+' · roll missing')))]
    const lines=new Map()
    for(const h of entries)for(const r of h.rows){
      if(!lines.has(r.id))lines.set(r.id,[])
      lines.get(r.id).push(r)
    }
    labels.push({text:'Muster roll '+rolls.join(', ')+'   ·   Valuation date '+fmtDate(day),lines})
  }
  const cols=[...item,...labels.flatMap(()=>groupCols)]
  const rows=w.items.map(a=>[...identity(a),...labels.flatMap(d=>breakdown(a,d.lines.get(a.id)||[],grouped?'0':a.prev))])
  const amounts=labels.flatMap((_,i)=>[5,7,9,11].map(n=>n+9*i))
  return {title:grouped?'Muster roll wise valuation':'Previous valuation detail',cols,rows:labels.length?rows:[],numbers:num(cols.length-3,3),
    groups:grouped?labels.map(g=>g.text):[],summary:[totals(rows,amounts)],note:(grouped?'Only dated books are included. ':'Includes opening quantities and dated books. ')+'Rates use the recorded split or the work’s estimate. Material includes extra charges. A dash means unknown.'}
}
function manual(w,v){
  const rows=w.items.map(a=>{
    const {q,portal}=summary(a.site)
    const active=v.rows.find(r=>r.id===a.id)
    const recorded=prior(w,a),balance=remaining(w,a)
    return [...identity(a),a.total,recorded?.toFixed(),balance?.toFixed(),...portal,q.toFixed(),(v.mode==='match'?recorded:balance)?.minus(q).toFixed(),a.rate,active?active.amount:'0.00']
  })
  for(const l of v.lumps)rows.push(['',l.description+' · '+lumpLabel(l),'',...Array(11).fill(''),l.amount])
  return {title:'Manual valuation',cols:[...item,'Sanctioned','Previous','Remaining',...fields,'Engineer qty',v.mode==='match'?'To match':'Balance after','Rate ₹','Amount ₹'],rows,
    numbers:num(12,3),summary:[['','Valuation total',...Array(12).fill(''),v.amount]],note:dateLabel(v)+' · Gross amount includes all lump sums. Extra charges are deducted in the material bill.'}
}
export function categoryBill(h,k){
  check(Object.hasOwn(bills,k)&&!h.imported,'Choose a completed manual valuation.')
  const mat=k==='mat'
  const rows=h.rows.map(r=>{
    const rate=savedRate(r,k),value=r[k]??cost(r.q,rate)
    return [...identity(r),r.q,rate,value,...mat?[r.extra]:[]]
  })
  for(const l of h.lumps||[])if(l.bill===k)rows.push(['',l.description+' · Lump sum','','','',l.amount,...mat?['0.00']:[]])
  const gross=subtotal(rows,5),extra=mat?subtotal(rows,6):'0.00'
  const net=blank(gross)||blank(extra)?null:D(gross).minus(extra).toFixed(2)
  const summary=mat?[['','Gross material amount','','','',gross,''],['','Less extra charges','','','',extra,'']]:[]
  summary.push(['',mat?'Net material payable':'Bill total','','','',net,...mat?['']:[]])
  const excluded=(h.lumps||[]).filter(l=>l.bill==='overall')
  const note=[dateLabel(h),h.mb?'Book '+h.mb+' / '+(h.page||'—'):'',excluded.length?'Overall-only lump sums excluded ₹'+totalOf(excluded,'amount'):'',
    blank(net)?'Incomplete · missing rate or extra charges. Do not use for payment.':'',h.mode==='match'?'Reconciliation only · check prior payments before use.':''].filter(Boolean).join(' · ')
  return {title:bills[k]+' bill',cols:[...item,'Quantity','Rate ₹',mat?'Gross ₹':'Amount ₹',...mat?['Extra charges ₹']:[]],rows,summary,numbers:num(mat?4:3,3),note,net,gross,extra}
}
export function dataTable(w,kind,v=valuation(w),i){
  if(kind==='previous'||kind==='muster')return previous(w,kind==='muster')
  if(kind==='manual')return manual(w,v)
  if(kind==='sanction'){
    const rows=w.items.map(a=>[...identity(a),a.total,a.rate,blank(a.sanctionAmount)?cost(a.total,a.rate):money(a.sanctionAmount)])
    return {title:'Sanction detail',cols:[...item,'Total quantity','Total rate ₹','Amount ₹'],rows,numbers:[3,4,5],summary:[totals(rows,[5])],note:'Printed sanction amounts take precedence over rounded unit prices.'}
  }
  if(kind==='materials'){
    const rows=w.materials.map(m=>{
      const active=v.materials.find(r=>r.code===m.code)
      return [m.code,m.name,m.unit,m.total,materialBalance(w,m)?.toFixed(),active?.q??'0',m.rate,active?active.amount:'0.00']
    })
    return {title:'Material components',cols:['Code','Material','Unit','Total quantity','Remaining','Valuation qty','Rate ₹','Amount ₹'],rows,numbers:num(5,3),summary:[totals(rows,[7],'Listed materials')]}
  }
  if(kind==='boq')return {title:'Bill of quantities',cols:[...item,'Material code × quantity per unit'],rows:w.items.map(a=>[...identity(a),a.recipe.map(m=>m.code+' × '+m.factor).join(' · ')||(a.noMaterials?'No materials':'Not linked')]),numbers:[]}
  if(kind==='recipe'){
    const a=w.items[i]
    return {title:'BOQ · '+a.code,cols:['Code','Material','Unit','Quantity per unit'],numbers:[3],note:a.name+' · '+a.unit,
      rows:w.materials.map(m=>{
        const linked=a.recipe.filter(c=>c.code.trim().toLowerCase()===m.code.trim().toLowerCase())
        return [m.code,m.name,m.unit,linked.length?sum(linked.map(c=>c.factor)).toFixed():'']
      })}
  }
  if(kind==='measure'){
    const a=w.items[i]
    return {title:'Measurements · '+a.code,cols:['Source','Description',...fields,'Quantity'],numbers:num(6,2),
      rows:[...a.estimate.map(e=>['Estimate',e.description,...e.values,e.printed]),...a.site.map(r=>['Site',a.name,...r,qty(measure(r)?.q)])],note:a.name+' · '+a.unit}
  }
  if(kind==='reports'){
    const rows=records(w).map(h=>[fmtDate(h.date),modeName(h),h.mb,h.page,h.roll,h.rows.length,h.amount])
    return {title:'Valuation reports',cols:['Date','Record','Book','Page','Muster roll','Activities','Gross ₹'],rows,numbers:[5,6]}
  }
  return categoryBill(records(w)[i],kind)
}
