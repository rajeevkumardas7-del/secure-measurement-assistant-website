import Decimal from './vendor/decimal.mjs'
Decimal.set({precision:36, rounding:Decimal.ROUND_HALF_UP})
export const D = x=>new Decimal(x)
export const blank = x=>x==null || String(x).trim()===''
export const sum = values=>values.reduce((s,v)=>s.plus(v),D(0))
export const fields=['No.','L','B','D','CF']
export const trades=['un','semi','skill']
export const bills={un:'Labour',mat:'Material',semi:'Semi-skilled',skill:'Skilled'}
export const rateNames=['Unskilled','Semi-skilled','Skilled']
export const today=()=>{const now=new Date();return new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)}
export const stage=()=>({date:today(),mb:'',page:'',roll:'',from:'',to:'',days:'',wage:'',paid:'',semiPaid:'',skillPaid:'',materialPaid:'',remarks:'',progress:'',engineer:''})
export const work=()=>({version:1,id:crypto.randomUUID(),name:'',code:'',block:'',gram:'',gp:'',sanctionLabour:'',payments:[],items:[],materials:[],history:[],stage:stage(),warnings:[]})
export const activity=()=>({id:crypto.randomUUID(),code:'',name:'',unit:'',total:'',prev:'0',rate:'',un:'',semi:'',skill:'',estimate:[],site:[],recipe:[]})
export const material=()=>({code:'',name:'',unit:'',total:'',prev:'0',rate:''})
export const key=x=>String(x||'').replace(/\s/g,'').toLowerCase()
export const money=x=>blank(x)?'—':D(x).toFixed(2)
export const qty=x=>blank(x)?'—':D(x).toFixed(4)
export const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x)
export const fmtDate=x=>validDate(x)?x.split('-').reverse().join('/'):'—'
export const amount=(q,r)=>blank(r)?null:D(q).times(r).toFixed(2)
export const totalOf=(rows,k)=>rows.some(r=>blank(r[k]))?null:sum(rows.map(r=>r[k])).toFixed(2)
export const check=(ok,message)=>{if(!ok)throw Error(message)}
export function number(v,label='Value'){
  const text=String(v).trim()
  check(/^(?:\d{1,13}(?:\.\d{0,16})?|\.\d{1,16})$/.test(text),label+' needs a non-negative number.')
  return D(text)
}
// A replacement item can deduct one material while adding another.
export function coefficient(v){
  const text=String(v).trim()
  const n=number(text.replace(/^-/,''),'BOQ per unit')
  return text.startsWith('-')?n.negated():n
}
// Small arithmetic grammar. A pasted expression is never executed as JavaScript.
export function expression(input){
  const s=String(input).trim().replace(/[×xX]/g,'*').replace(/÷/g,'/').replace(/[−–]/g,'-')
  check(s.length<=90,'Expression is too long.')
  const tokens=s.match(/\d+(?:\.\d*)?|\.\d+|\S/g)||[]
  let i=0
  function atom(){
    const t=tokens[i++]
    if(t==='-'||t==='+')return atom().times(t==='-'?-1:1)
    if(t==='('){const r=add();check(tokens[i++]===')','Check the brackets.');return r}
    return number(t,'Dimension')
  }
  function product(){
    let n=atom()
    while(['*','/'].includes(tokens[i])){
      const op=tokens[i++],b=atom()
      check(op!=='/'||!b.isZero(),'Cannot divide by zero.')
      n=op==='*'?n.times(b):n.div(b)
    }
    return n
  }
  function add(){
    let n=product()
    while(['+','-'].includes(tokens[i]))n=n.plus(productAfterSign())
    return n
  }
  function productAfterSign(){const sign=tokens[i++];return product().times(sign==='-'?-1:1)}
  const n=add()
  check(i===tokens.length && n.abs().lt('1e13'),'Check the expression.')
  return n
}
export function measure(values){
  check(values.length===5,'Expected five dimensions.')
  if(values.every(blank))return null
  const factors=values.map((v,i)=>{
    const n=blank(v)?D(1):expression(v)
    check(!i||n.gte(0),'Use a negative No. for deductions, not a negative dimension.')
    return n
  })
  return {factors,q:factors.reduce((a,b)=>a.times(b))}
}
export function summary(rows){
  const active=rows.filter(r=>r.some(x=>!blank(x)))
  const lines=active.map(measure)
  const q=sum(lines.map(x=>x.q))
  if(lines.length<=1)return {q,portal:active[0]||Array(5).fill('')}
  const portal=fields.map((_,i)=>active.every(r=>blank(r[i]))?'':sum(lines.map(x=>x.factors[i])).div(lines.length).toDecimalPlaces(16).toFixed())
  let base=measure([...portal.slice(0,4),'1']).q
  if(q.gt(0)&&base.lte(0)){
    portal[0]='1'
    base=measure([...portal.slice(0,4),'1']).q
  }
  const cf=base.isZero()?D(0):q.div(base)
  const rounded=cf.toSignificantDigits(12)
  portal[4]=(base.times(rounded).minus(q).abs().lte('0.0000001')?rounded:cf).toFixed()
  return {q,portal}
}
export function prior(w,item){
  if(blank(item.prev))return null
  return sum(w.history.flatMap(h=>h.rows.filter(r=>r.id===item.id).map(r=>r.q))).plus(number(item.prev,'Previous quantity'))
}
export function remaining(w,item){
  return blank(item.total)||blank(item.prev)?null:number(item.total,'Sanction quantity').minus(prior(w,item))
}
export function materialBalance(w,m){
  if(blank(m.total)||blank(m.prev))return null
  const used=sum(w.history.flatMap(h=>h.materials.filter(v=>key(v.code)===key(m.code)).map(v=>v.q)))
  return number(m.total).minus(m.prev).minus(used)
}
// Old drafts with measurements were new entries. Keep their original meaning.
export const matching=w=>w.stage.mode?w.stage.mode==='match':
  !w.items.some(a=>a.site.length)&&(w.history.length>0||w.items.some(a=>!blank(a.prev)&&D(a.prev).gt(0)))
export const target=(w,a)=>matching(w)?prior(w,a):remaining(w,a)
export function materialRate(a){
  if(!blank(a.mat))return a.mat
  if(blank(a.rate)||trades.some(k=>blank(a[k])))return null
  const net=D(a.rate).minus(sum(trades.map(k=>a[k])))
  return net.lt(0)?null:net.toFixed()
}
export function checkLumps(lumps=[]){
  check(Array.isArray(lumps),'Invalid lump sums.')
  for(const l of lumps){
    check(l&&typeof l.description==='string'&&l.description.trim()&&(l.bill==='overall'||Object.hasOwn(bills,l.bill)),'Check the lump sum and bill category.')
    check(number(l.amount,'Lump sum').gt(0)&&/^\d+(\.\d{1,2})?$/.test(l.amount),'Use a positive lump sum with up to two decimal places.')
  }
}
export const gross=(rows,lumps=[])=>totalOf([...rows,...lumps],'amount')
export function validateItem(a){
  check(a.code.trim()&&a.name.trim()&&a.unit.trim(),'Enter code, name and unit.')
  for(const k of ['total','prev','rate','mat','extra',...trades])if(!blank(a[k]))number(a[k],k)
  check(!blank(a.total),'Enter the sanctioned quantity.')
  check(!blank(a.prev),'Confirm the opening quantity in Sanction detail. Enter 0 only for a new work.')
  if(trades.every(k=>!blank(a[k]))&&!blank(a.rate))check(sum(trades.map(k=>a[k])).lte(a.rate),'The labour rates exceed the item rate. Check the portal.')
  const mat=materialRate(a)
  if(!blank(mat)&&!blank(a.rate)&&trades.every(k=>!blank(a[k])))check(sum([mat,...trades.map(k=>a[k])]).minus(a.rate).abs().lt('0.000001'),'The four rates must add up to the total rate.')
  if(!blank(a.extra))check(!blank(mat)&&D(a.extra).lte(mat),'Extra charges cannot exceed the material rate.')
}
export function valuation(w){
  const rows=[],issues=[],warnings=[],used=new Map()
  const s=w.stage,match=matching(w),lumps=s.lumps??[]
  checkLumps(lumps)
  if(!w.name.trim()||!w.code.trim())issues.push('Enter the work name and code in Work details.')
  if(!validDate(s.date) || !match&&w.history.some(h=>h.date>s.date))issues.push('Choose a date on or after the latest valuation.')
  if(s.from&&s.to&&s.from>s.to)issues.push('Check the muster roll period.')
  for(const k of ['days','wage','paid','semiPaid','skillPaid','materialPaid'])if(!blank(s[k]))number(s[k],k)
  let hasRecipe=true
  for(const a of w.items){
    const {q,portal}=summary(a.site)
    if(q.isZero()&&!a.site.some(r=>r.some(x=>!blank(x))))continue
    try{
      validateItem(a)
      check(q.gt(0),'Net site quantity must be positive.')
      if(a.site.length>1)check(measure(portal).q.minus(q).abs().lte('0.0000001'),'Check the equivalent portal row. The site total cannot be reproduced.')
      if(match){
        check(q.minus(prior(w,a)).abs().lt('0.00005'),'Match the recorded quantity of '+qty(prior(w,a))+' or choose New quantity.')
      }else check(q.lte(remaining(w,a)),'Site quantity exceeds the balance.')
      check(!blank(a.rate),'Enter the sanction or portal rate.')
    }catch(e){issues.push((a.code||'Activity')+' · '+e.message)}
    const parts=trades.map(k=>amount(q,a[k]))
    if(parts.includes(null))warnings.push(a.code+' · Labour split incomplete. Enter 0 only for confirmed zero rates.')
    const {id,code,name,unit,rate,estimate,site,extra}=a,matRate=materialRate(a)
    if(blank(extra)&&!blank(matRate)&&D(matRate).gt(0))warnings.push(code+' · Confirm extra charges per unit before using the net material bill.')
    rows.push({id,code,name,unit,rate,estimate,site,portal,matRate,mat:amount(q,matRate),extra:blank(matRate)?null:D(matRate).isZero()?'0.00':amount(q,extra),q:q.toFixed(),amount:amount(q,rate),rates:trades.map(k=>a[k]),un:parts[0],semi:parts[1],skill:parts[2],labour:parts.includes(null)?null:sum(parts).toFixed(2)})
    if(!a.recipe.length&&!a.noMaterials){hasRecipe=false;warnings.push(code+' · No material recipe confirmed.')}
    for(const component of a.recipe){
      const k=key(component.code)
      const n=q.times(coefficient(component.factor))
      used.set(k,(used.get(k)||D(0)).plus(n))
    }
  }
  if(!rows.length&&!lumps.length)issues.push('Add a site measurement to begin.')
  const materials=[]
  for(const [k,n] of used){
    const m=w.materials.find(x=>key(x.code)===k)
    if(!m){issues.push('Missing material '+k);continue}
    const balance=materialBalance(w,m)
    if(n.lt('-0.0000001'))(match?warnings:issues).push(m.code+' · Net material use is negative. Check the base and replacement activities.')
    if(!match&&balance&&n.minus(balance).gt('0.0000001'))issues.push(m.code+' · Material quantity exceeds the balance.')
    if(blank(m.rate)||!m.unit||!balance)warnings.push(m.code+' · Confirm material unit, balance and rate from E-MB.')
    materials.push({...m,balance:balance?.toFixed()??null,q:n.toFixed(),amount:amount(n,m.rate)})
  }
  const max=blank(s.days)||blank(s.wage)?null:amount(s.days,s.wage)
  const un=totalOf(rows,'un')
  if(!match&&max!==null&&un!==null&&D(un).gt(max))issues.push('Unskilled labour exceeds person days × daily wage.')
  const previous=totalOf(w.history,'un')
  const labourBalance=blank(w.sanctionLabour)||previous===null?null:D(w.sanctionLabour).minus(previous).toFixed(2)
  if(!match&&labourBalance!==null&&un!==null&&D(un).gt(labourBalance))issues.push('Unskilled labour exceeds the remaining labour sanction.')
  const available=max===null||un===null?null:D(max).minus(un).toFixed(2)
  return {...s,mode:match?'match':'new',lumps,id:crypto.randomUUID(),rows,materials,issues,warnings,max,un,previous,labourBalance,available,amount:gross(rows,lumps),labour:totalOf(rows,'labour'),material:hasRecipe?totalOf(materials,'amount'):null}
}
export function complete(w){
  const current=valuation(w)
  check(!current.issues.length,current.issues.join(' '))
  current.work={name:w.name,code:w.code,gram:w.gram,gp:w.gp,block:w.block}
  // A reconciliation is a separate report. It must never consume the sanction twice.
  const records=current.mode==='match'?(w.matches??=[]):w.history
  records.push(structuredClone(current))
  for(const a of w.items)a.site=[]
  w.stage=stage()
  w.stage.date=[today(),current.date,...w.history.map(h=>h.date)].sort().at(-1)
  return current
}
export function dates(w){
  const days=[...new Set(w.history.map(h=>h.date))].sort()
  return {days,rows:w.items.map(a=>[a.code,a.name,...days.flatMap(day=>{
    const lines=w.history.filter(h=>h.date===day).flatMap(h=>h.rows.filter(r=>r.id===a.id))
    return [qty(sum(lines.map(r=>r.q))),money(totalOf(lines,'amount')),money(totalOf(lines,'labour'))]
  })])}
}
export function bill(w,day){
  const list=w.history.filter(h=>h.date<=day)
  const grouped=new Map()
  for(const h of list)for(const m of h.materials){
    const k=JSON.stringify([key(m.code),m.unit,m.rate])
    const g=grouped.get(k)||{...m,q:'0',amount:'0'}
    g.q=D(g.q).plus(m.q).toFixed()
    g.amount=totalOf([g,m],'amount')
    grouped.set(k,g)
  }
  const materials=[...grouped.values()]
  const gross=totalOf(list,'amount')
  const payments=w.payments.filter(p=>p.date<=day)
  const vouchers=payments.filter(p=>p.kind==='material')
  const paid=vouchers.length?totalOf(vouchers,'amount'):totalOf(list,'materialPaid')
  const material=totalOf(list,'material')
  const due=paid==null||material==null?null:D(material).minus(paid).toFixed(2)
  return {list,materials,gross,paid,material,due,payments}
}
