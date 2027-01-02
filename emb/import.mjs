import {work,activity,material,key,D,measure,number,blank,check,stage,sum,totalOf,validDate,coefficient,summary,checkLumps,gross,amount} from './valuation.mjs'

const clean=v=>String(v??'').trim()
const num=v=>clean(v).replace(/,/g,'')
// Chhattisgarh labour categories. Prices come from this PDF, never from a fixed annual wage.
const groups={un:['0114','0115'],semi:['0103','0112','0124','0125','0128','0141'],skill:['0102','0111','0116','0123','0126','0130','0131','0133']}
const tradeOf=code=>Object.keys(groups).find(t=>groups[t].includes(code))
const digits=v=>/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)
const printedRate=(perUnit,amount,quantity)=>{
  const cost=number(amount)
  if(perUnit!==null&&perUnit.times(quantity).minus(cost).abs().lte('0.0050001'))return perUnit
  return cost.div(quantity)
}
function readRates(a,w){
  const entries=a.labourLines||[]
  const rates={un:D(0),semi:D(0),skill:D(0)}
  const q=digits(a.total)&&number(a.total).gt(0)?number(a.total):null
  let complete=!!a.hasList&&!!(entries.length||a.recipe.length)
  for(const line of entries){
    const group=tradeOf(line.code)
    if(!group||!digits(line.price)||!digits(line.factor)){
      w.warnings.push(a.code+' · Check labour '+line.code+' and enter the missing rates.')
      complete=false
      continue
    }
    let part=number(line.factor).times(number(line.price))
    if(q&&digits(line.amount))part=printedRate(part,line.amount,q)
    rates[group]=rates[group].plus(part)
  }
  if(q&&digits(a.unWage))rates.un=printedRate(rates.un,a.unWage,q)
  for(const t of Object.keys(groups)){
    if(complete||(t==='un'&&q&&digits(a.unWage)))a[t]=rates[t].toDecimalPlaces(12).toFixed()
  }
  if(complete&&digits(a.rate)){
    const residual=number(a.rate).minus(sum([a.un,a.semi,a.skill]))
    if(residual.gte(0))a.mat=residual.toDecimalPlaces(12).toFixed()
    else w.warnings.push(a.code+' · Check the material rate. Wages exceed this total rate.')
  }
  if(complete&&!a.recipe.length)a.noMaterials=true
}
const codeOf=s=>clean(s).replace(/\s/g,'').replace(/\.(?=[A-Za-z]$)/,'')
const dateOf=v=>{
  const s=clean(v)
  const d=s.match(/^(\d\d?)[-/](\d\d?)[-/](\d{4})/)
  const date=d?[d[3],d[2].padStart(2,'0'),d[1].padStart(2,'0')].join('-'):s
  return validDate(date)?date:''
}
function location(w){
  const parts=w.name.split(/\s+-\s+/)
  if(parts.length>=3&&(!w.gp||key(w.gp)===key(parts[0]))){w.gp||=parts[0];w.gram||=parts[1]}
  return w
}

// SECURE prints cells in table order, even when a description wraps to another line.
// Locate each column by its printed heading, never by the count of nonempty cells.
export function estimate(pages){
  const w=work(), first=pages[0]||[]
  const at=first.findIndex(t=>/^\d{8,}\/(?:[\w-]+\/)+\d+$/i.test(t[2]))
  if(at>0){w.code=first[at][2];w.name=first[at-1][2]}
  for(const [k,re] of [['gp',/^grama? panchayat\s*:/i],['block',/^block\s*:/i]]){
    const index=first.findIndex(t=>re.test(t[2]))
    if(index>=0)w[k]=first[index+1]?.[2]||''
  }
  const cells=pages.flatMap(p=>p.filter(([x,y,t])=>y>26&&t!=='about:blank'&&!(x>500&&y>800&&/^\d+\/\d+$/.test(t))))
  let a,mode='',deduct=false,cols,origin,desc
  for(let i=0;i<cells.length;i++){
    const [x,y,t]=cells[i]
    const next=n=>cells[i+n]?.[2]||''
    if(/^\d+$/.test(t)&&x<75&&next(2)==='--'&&/^[a-z0-9][\w. ]{2,}$/i.test(next(1))){
      a=activity();a.code=codeOf(next(1));a.source='Estimate';a.prev=''
      origin=x;desc=cells[i+1][0]
      w.items.push(a);mode='name';deduct=false;i+=2;continue
    }
    if(!a)continue
    if(/^Sl\.?\s*No\.?$/i.test(t)&&next(1)==='Description'){
      check(cells.slice(i+2,i+8).map(c=>c[2]).join('').replace(/[\s.]/g,'').toLowerCase()==='nolbdcfquantity','Unrecognized measurement headings. Check the PDF format.')
      cols=cells.slice(i,i+9).map(c=>c[0]);mode='measure';i+=7;continue
    }
    if(mode==='name'){
      if(x>=desc-3&&t!=='VB-G RAM')a.name=(a.name+' '+t).trim()
      continue
    }
    if(Math.abs(x-origin)>4)continue
    if(/^deduction/i.test(t)){deduct=true;continue}
    if(/^details$/i.test(t)){deduct=false;continue}
    if(t==='LIST'){a.hasList=true;mode='list';continue}
    if(/^Unskilled wage$/i.test(t)&&digits(num(next(1)))){a.unWage=num(next(1));continue}
    if(t==='Total Quantity'){mode='total';continue}
    if(t==='Say'){
      const say=next(1).match(/^([\d.,]+)\s*(.+?)$/)
      if(say){a.total=num(say[1]);a.unit=say[2].trim()}
      const rate=cells.slice(i+1,i+7).map(c=>c[2]).join(' ').match(/@\s*\([^)]*\)\s*([\d.,]+)\s*\//)
      if(rate){
        a.rate=num(rate[1])
        const cost=num(next(4))
        if(digits(cost))a.sanctionAmount=cost
      }
      mode='';continue
    }
    if(!cols||!(mode==='measure'&&/^\d+$/.test(t)||mode==='list'&&/^[a-z]*\d+$/i.test(t)))continue
    const parts=Array(9).fill('')
    while(i+1<cells.length&&cells[i+1][0]>origin+5){
      const [pos,,text]=cells[++i]
      const k=cols.findIndex(c=>Math.abs(c-pos)<=4)
      if(k>0)parts[k]+=(parts[k]&&(k===1||mode==='list'&&k===3)?' ':'')+text
    }
    if(mode==='measure'){
      const values=parts.slice(2,7).map(num),printed=num(parts[7])
      if((deduct||printed.startsWith('-'))&&!values[0].startsWith('-'))values[0]=values[0]?'-('+values[0]+')':'-1'
      let verified=false
      try{verified=!!printed&&measure(values)?.q.minus(printed).abs().lte('0.000051')}catch{}
      if(!verified)w.warnings.push(a.code+' row '+t+' · Check quantity against the PDF before use.')
      a.estimate.push({description:parts[1],values,printed,verified})
    }else{
      const factor=num(parts[4]),unit=parts[3]
      if(/^01/.test(t)&&/^days?$/i.test(unit)){
        a.labourLines??=[]
        a.labourLines.push({code:t,factor,price:num(parts[5]),amount:num(parts[8])})
        continue
      }
      if(!/^-?\d+(\.\d+)?$/.test(factor)||!unit){a.partialList=true;w.warnings.push(a.code+' · Check BOQ '+t);continue}
      a.recipe.push({code:t,factor,printedTotal:num(parts[7]),price:num(parts[5]),cost:num(parts[8])})
      if(!w.materials.some(m=>key(m.code)===key(t)))w.materials.push({...material(),code:t,name:parts[1],unit,ref:num(parts[5]),prev:''})
    }
  }
  check(w.items.length,'No SECURE detailed estimate table found. For a scan, use the Windows reader or enter activities manually.')
  for(const item of w.items){
    const half=(item.name.length-1)/2
    if(Number.isInteger(half)&&half>12&&item.name.slice(0,half)===item.name.slice(half+1))item.name=item.name.slice(0,half)
    readRates(item,w)
    // The printed per-unit factor may be rounded more than the BOQ total.
    for(const part of item.recipe){
      if(!item.total||!number(item.total).gt(0)||!/^-?\d+(\.\d+)?$/.test(part.printedTotal))continue
      const places=part.printedTotal.split('.')[1]?.length||0
      const tolerance=D(10).pow(-places).div(2).plus('0.000000001')
      const total=coefficient(part.printedTotal)
      if(total.minus(coefficient(part.factor).times(item.total)).abs().gt(tolerance)){
        part.factor=total.div(item.total).toDecimalPlaces(16).toFixed()
      }
    }
    // SECURE includes charges in the material share. Use each signed BOQ line,
    // including replacements, and its printed amount when the price was rounded.
    if(!blank(item.mat)&&!item.partialList&&digits(item.total)&&D(item.total).gt(0)&&item.recipe.every(r=>digits(r.price))){
      const base=sum(item.recipe.map(r=>{
        const rate=coefficient(r.factor).times(r.price)
        if(!/^-?\d+(\.\d+)?$/.test(r.cost))return rate
        const printed=coefficient(r.cost)
        return rate.times(item.total).minus(printed).abs().lte('0.0050001')?rate:printed.div(item.total)
      }))
      const extra=D(item.mat).minus(base)
      if(extra.gte(0)&&base.gte(0))item.extra=extra.toDecimalPlaces(12).toFixed()
      else w.warnings.push(item.code+' · Review BOQ charges against the estimate.')
    }
    if(!item.total||!item.rate||!item.estimate.length)w.warnings.push(item.code+' · Check missing estimate details.')
    else if(item.estimate.every(r=>r.verified)&&sum(item.estimate.map(r=>r.printed)).minus(item.total).abs().gt('0.005'))w.warnings.push(item.code+' · Sum differs from the printed sanction. Review the estimate.')
  }
  w.warnings.unshift('Estimate quantities and rates are references. Confirm balances and rates from E-MB before completing.')
  return location(w)
}

export async function readPDF(file,progress){
  const lib=await import('./vendor/pdf.min.mjs')
  lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href
  const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:true,verbosity:0})
  try{
    const pdf=await task.promise
    check(pdf.numPages<=100,'Split the PDF into files of at most 100 pages.')
    const pages=[]
    for(let n=1;n<=pdf.numPages;n++){
      progress(n,pdf.numPages)
      const page=await pdf.getPage(n)
      const {items}=await page.getTextContent()
      pages.push(items.filter(t=>t.str?.trim()).map(t=>[Math.round(t.transform[4]),Math.round(page.view[3]-t.transform[5]),t.str.trim()]))
      page.cleanup()
    }
    const w=estimate(pages)
    if(pages.some(p=>p.length<5))w.warnings.push('Some pages had no readable text. Check for missing items.')
    return w
  }finally{await task.destroy()}
}

function match(rows,code,name){
  const candidates=rows.filter(r=>key(code)&&key(r.code)===key(code))
  if(candidates.length===1)return candidates[0]
  const named=(candidates.length?candidates:rows).filter(r=>name&&key(r.description||r.name)===key(name)&&(!code||!r.code||key(r.code)===key(code)))
  return named.length===1?named[0]:null
}
export function mergeEstimate(w,ref){
  check(!ref.code||!w.code||key(w.code)===key(ref.code),'Work codes differ. Open the matching estimate.')
  const pending=[],seen=new Set()
  for(const item of ref.items){
    const a=match(w.items,item.code,item.name)
    if(a&&!seen.has(a.id)&&match(ref.items,a.code,a.name)===item){pending.push([a,item]);seen.add(a.id)}
    else w.warnings.push(item.code+' · No unique match. Check the estimate and add manually.')
  }
  check(pending.length,'No matching activities. Check work and activity codes.')
  for(const [a,item] of pending){
    if(!a.code||key(a.code)===key(item.code))a.code=item.code
    a.unit||=item.unit
    for(const h of w.history.filter(h=>h.imported))for(const r of h.rows)if(r.id===a.id){
      r.unit||=a.unit
      r.code||=a.code
    }
    a.estimate=item.estimate
    a.estimateRates={rate:item.rate,un:item.un,mat:item.mat,semi:item.semi,skill:item.skill,extra:item.extra}
    if(!a.confirmedRates&&(!a.rate||a.source==='Estimate'||(a.source==='E-File'&&!a.portalRates&&item.rate&&D(a.rate).minus(item.rate).abs().lte('0.0051'))))a.rate=item.rate||a.rate
    if(!a.confirmedRates){
      for(const field of ['un','semi','skill'])if(blank(a[field])||a.source==='Estimate'||a.ratesFromPDF)a[field]=item[field]??''
      const consistent=['rate','un','semi','skill'].every(k=>!blank(a[k])&&!blank(item[k])&&D(a[k]).eq(item[k]))
      a.mat=consistent?item.mat:''
      a.extra=consistent?item.extra:''
      if(!consistent)w.warnings.push(a.code+' · Rate split differs from the PDF or is incomplete. Check extra charges.')
      if(!a.portalRates)a.ratesFromPDF=true
    }
    if(item.noMaterials&&!a.recipe.length)a.noMaterials=true
    if(item.recipe.length){a.recipe=item.recipe;a.noMaterials=false}
    else if(a.recipe.length)w.warnings.push(a.code+' · No new BOQ found. The saved material recipe was retained.')
  }
  for(const m of ref.materials){
    const known=w.materials.find(x=>key(x.code)===key(m.code))
    if(!known)w.materials.push(m)
    else{known.unit||=m.unit;known.ref=m.ref}
  }
  if(w.items.every(a=>a.code&&a.unit))w.warnings=w.warnings.filter(t=>!t.startsWith('Some E-File codes or units'))
  w.warnings=[...new Set([...w.warnings,...ref.warnings])]
  return pending.length
}
function capturePayments(w,info){
  const seen=new Set()
  const add=(kind,ref,day,value,voucher='',period='')=>{
    const date=dateOf(day),amount=num(value)
    if(!date||!clean(ref)||!/^\d+(\.\d+)?$/.test(amount)){
      w.warnings.push('A payment lacked a reference, valid amount or date. Check the portal before billing.')
      return
    }
    const entry={kind,ref:clean(ref),date,amount:number(amount).toFixed(),voucher:clean(voucher),period}
    const id=JSON.stringify(entry)
    if(!seen.has(id))w.payments.push(entry)
    seen.add(id)
  }
  for(const roll of info.portal_labour_payments||[]){
    if(!['unskilled','skilled_semi_combined'].includes(roll.kind))continue
    if(roll.work_code&&key(roll.work_code)!==key(w.code))continue
    for(const [date,amount] of Object.entries(roll.paid_by_date||{})){
      add(roll.kind,roll.muster_roll,date,amount,'',[roll.period_from,roll.period_to].filter(Boolean).join(' – '))
    }
  }
  for(const p of info.portal_material_payments||[]){
    if(p.source==='portal'&&key(p.work_code)===key(w.code))add('material',p.code,p.payment_date,p.amount,p.voucher)
  }
  w.payments.sort((a,b)=>a.date.localeCompare(b.date))
}
export function capture(data){
  const w=work(), info=data.work||{}, page=info.page_details||{}
  w.code=clean(data.work_code||info.code);w.name=clean(info.name)
  check(w.code&&(!info.code||key(info.code)===key(w.code)),'Missing or conflicting work codes in capture.')
  w.gp=clean(info.panchayat);w.gram=clean(info.gram||info.village);w.block=clean(info.Block||info.block)
  w.stage.mb=clean(page.measurement_book);w.stage.page=clean(page.page_number);w.stage.roll=clean(page.muster_roll)
  w.stage.days=num(info['Total Person Days'])
  w.stage.engineer=clean(page.engineer_name)
  w.sanctionLabour=num(info['Total Sanction Unskilled Labour'])
  capturePayments(w,info)
  w.stage.date=dateOf(page.measurement_date)||w.stage.date
  const period=clean(page.measurement_period).match(/\d\d?\/\d\d?\/\d{4}/g)||[]
  w.stage.from=dateOf(period[0]);w.stage.to=dateOf(period[1])
  for(const r of data.rows||[]){
    const ref=match(page.activities||[],r.code,r.name)
    const v=ref?.values||{}
    w.items.push({...activity(),code:clean(ref?.code||r.code),name:clean(r.name||ref?.description),unit:clean(ref?.unit||r.unit),total:num(r.sanction_quantity??r.quantity),sanctionAmount:num(r.total),portalRates:!!ref,prev:num(r.previous_quantity),rate:num(v.txt_unitcost??r.unit_price),un:num(v.txt_unskilledSoR),semi:num(v.txt_semiskilledSoR),skill:num(v.txt_skilledSoR),source:'E-File'})
  }
  for(const m of page.materials?.length?page.materials:info.e_file_materials||[]){
    const v=m.values||{},t=num(v.txt_totalQty_mat??v.txt_totalQty??m.quantity),b=num(v.txt_RemainingQty_mat??m.balance)
    w.materials.push({...material(),code:clean(m.code),name:clean(m.description||m.name),unit:clean(m.unit),rate:num(v.matunitcost??m.rate),total:t,prev:t&&b?number(t).minus(number(b)).toFixed():''})
  }
  const books=new Set()
  for(const b of data.books||[]){
    check(key(b.work_code)===key(w.code),'A measurement book belongs to another work.')
    check(b.id&&!books.has(key(b.id)),'Duplicate or missing measurement book ID.')
    books.add(key(b.id))
    const groups=new Map()
    for(const entry of b.rows||[]){
      const a=match(w.items,entry.code,entry.name)
      check(a,'Cannot identify previous activity '+(entry.code||entry.name)+'. Check the capture.')
      const date=dateOf(entry.measurement_date||b.measurement_date)
      check(date,'Missing measurement date in book '+b.id)
      if(!groups.has(date))groups.set(date,[])
      groups.get(date).push({id:a.id,code:a.code,name:a.name,unit:a.unit,q:number(num(entry.quantity),'Book quantity').toFixed(),
        rate:num(entry.unit_price)||null,amount:num(entry.total)||null,labour:num(entry.labour_amount)||null,un:num(entry.unskilled_amount)||null,
        semi:num(entry.semi_skilled_amount)||null,skill:num(entry.skilled_amount)||null})
    }
    const whole=groups.size===1
    const period=clean(b.measurement_period).match(/\d\d?\/\d\d?\/\d{4}/g)||[]
    for(const [date,rows] of groups){
      const roll=clean(b.muster_roll)
      const amounts=whole?b:{}
      const warnings=['Imported book. Check missing measurements, material details and payments against the portal.']
      if(!whole)warnings.push('Multiple dates in one book. Undivided book payments are not assigned to individual dates.')
      w.history.push({...stage(),id:crypto.randomUUID(),date,mb:clean(b.measurement_book||b.id),page:clean(b.page_number),
        roll,from:dateOf(b.period_start||period[0]),to:dateOf(b.period_end||period[1]),present:dateOf(b.presentation_date),
        progress:clean(b.work_progress),remarks:clean(b.remarks),engineer:clean(b.assistant_name),days:num(amounts.person_days),
        paid:num(amounts.muster_roll_amount),semiPaid:num(amounts.semi_skilled_paid),skillPaid:num(amounts.skilled_paid),
        rows,materials:[],amount:totalOf(rows,'amount'),un:num(amounts.unskilled_amount??amounts.labaur_cost)||totalOf(rows,'un'),
        labour:totalOf(rows,'labour')??(num(amounts.labaur_cost)||null),material:num(amounts.material_amount)||null,imported:true,warnings})
    }
  }
  w.history.sort((a,b)=>a.date.localeCompare(b.date))
  for(const a of w.items){
    const recorded=sum(w.history.flatMap(h=>h.rows.filter(r=>r.id===a.id).map(r=>r.q)))
    if(a.prev)a.prev=number(a.prev).minus(recorded).toFixed()
    check(!a.prev||D(a.prev).gte(0),'Previous quantities disagree for '+a.code)
  }
  if(data.unmatched?.length||data.failures?.length||data.unavailable_years?.length){
    w.warnings.push('The E-File capture reported gaps. Check previous quantities and enter any additional opening quantities.')
    for(const a of w.items)a.prev=''
  }
  if(w.items.some(a=>!a.code||!a.unit))w.warnings.push('Some E-File codes or units are missing. Attach the matching estimate PDF or enter the missing values under Edit rates.')
  check(w.items.length,'No sanctioned activities found in the E-File capture.')
  return location(w)
}

// Windows drafts identify repeated item codes by the numbered sanction row.
function desktopDraft(data){
  const c=data.capture, info=c.work||{}, snapshot=data.portal_page_snapshot
  check(data.version===1&&key(data.work_code)===key(c.work_code||info.code),'The work code differs from the saved capture.')
  if(snapshot){
    check(key(snapshot.code)===key(data.work_code),'The saved portal page is for a different work.')
    if(snapshot.page_details)info.page_details=snapshot.page_details
  }
  const w=capture(c)
  check(data.rows.length===w.items.length,'The draft sanction row count has changed.')
  const items=new Map()
  for(const [i,r] of data.rows.entries()){
    const a=w.items[i]
    check(Array.isArray(r)&&r.length===5&&r[1]===a.name&&number(r[2]).eq(a.total)&&!items.has(r[0]),'Check draft activity '+(i+1)+'. Its sanction details differ.')
    const code=clean(r[0]).replace(/^\d+:\s*/, '')
    if(!/^Activity \d+$/.test(code)){
      check(!a.code||key(a.code)===key(code),'Conflicting draft item code '+code)
      a.code=code
    }
    items.set(r[0],a)
    if(!blank(a.rate)&&!number(r[3]).eq(a.rate))w.warnings.push(a.code+' · Using the rate in the captured work. Check the draft rate.')
    if(blank(a.un)&&blank(a.semi)&&blank(a.skill)&&number(r[4]).gt(0))w.warnings.push(a.code+' · The Windows labour total is ₹'+r[4]+'. Confirm the three rates individually.')
  }
  const entered=new Map()
  for(const [id,,q] of data.entries||[]){
    check(items.has(id),'Unknown draft activity '+id)
    entered.set(id,(entered.get(id)||D(0)).plus(number(q)))
  }
  for(const [id,lines] of Object.entries(data.site_measurements||{})){
    const item=items.get(id)
    check(item&&Array.isArray(lines)&&lines.every(r=>Array.isArray(r)&&r.length===5&&r.every(x=>typeof x==='string')),'Invalid site rows for '+id)
    check(summary(lines).q.minus(entered.get(id)||0).abs().lte('0.0000001'),'Site measurements do not match the draft quantity for '+id)
    item.site=lines
    entered.delete(id)
  }
  for(const [id,q] of entered){
    if(q.isZero())continue
    items.get(id).site=[[q.toFixed(),'','','','']]
    w.warnings.push(id+' · The draft only provided a total. Check the site dimensions.')
  }
  const refs=data.site_estimate_items||[]
  for(const item of w.items){
    const ref=match(refs,item.code,item.name)
    if(!ref){
      if(refs.length)w.warnings.push(item.code+' · Estimate missing or ambiguous. Check this item.')
      continue
    }
    item.estimate=ref.rows.map(row=>{
      const values=['no','l','b','d','cf'].map(k=>clean(row[k]))
      const printed=num(row.quantity)
      if((row.deduction===true||printed.startsWith('-'))&&!values[0].startsWith('-'))values[0]=values[0]?'-('+values[0]+')':'-1'
      let verified=false
      try{verified=!!printed&&measure(values)?.q.minus(printed).abs().lte('0.000051')}catch{}
      return {description:clean(row.description),values,printed,verified}
    })
    for(const part of ref.boq||[]){
      const code=clean(part.code),unit=clean(part.unit)
      if(/^01/.test(code)&&/^days?$/i.test(unit))continue
      const raw=num(part.quantity_per_unit_exact||part.quantity_per_unit)
      check(/^-?\d{1,13}(\.\d{1,42})?$/.test(raw),'Check the BOQ per unit for '+code)
      item.recipe.push({code,factor:D(raw).toDecimalPlaces(16).toFixed()})
      if(!w.materials.some(m=>key(m.code)===key(code)))w.materials.push({...material(),code,name:clean(part.name),unit,ref:num(part.pdf_rate),prev:''})
    }
  }
  w.stage.paid=num(data.site_muster_roll_amount)
  w.stage.wage=num(data.current_labour_wage)
  w.stage.page=clean(data.site_page_number)||w.stage.page
  return w
}

// Parse saved HTML in an inert template. Only text and form values leave this tree.
export function readHTML(text){
  const t=document.createElement('template')
  t.innerHTML=text
  const doc=t.content
  const str=e=>clean(e?.textContent).replace(/\s+/g,' ')
  const value=id=>{const e=doc.querySelector('[id$="_'+id+'" i]');return str(e?.querySelector('option[selected]'))||clean(e?.value)}
  const w=work()
  const fields=new Map()
  const label=x=>x.toLowerCase().replace(/[^a-z]/g,'')
  const rows=Array.from(doc.querySelectorAll('tr'),r=>Array.from(r.cells,c=>str(c)))
  for(const row of rows)for(let i=0;i<row.length;i++){
    const m=row[i].match(/^([^:]{1,35}):\s*(.+)$/)
    const k=label(m?m[1]:row[i])
    const v=m?.[2]||row[i+1]
    if(v&&/^(workcode|workname|nameofwork|grampanchayat|panchayat(name)?|block(name)?|village(name)?)$/.test(k))fields.set(k,v)
  }
  w.code=fields.get('workcode')||''
  w.name=fields.get('workname')||fields.get('nameofwork')||''
  w.gp=str(doc.querySelector('select[id*="panch" i] option[selected]'))||fields.get('grampanchayat')||fields.get('panchayatname')||fields.get('panchayat')||''
  w.block=fields.get('blockname')||fields.get('block')||''
  w.gram=fields.get('village')||fields.get('villagename')||''
  const saved=text.slice(0,4500).match(/<!--\s*saved from url=\(\d+\)(https:\/\/vbgramgrep\.dord\.gov\.in\/vbgramg\/specific_work_rpt_dtl\.aspx\?\S+)/i)
  if(saved){
    const params=new URL(saved[1].replaceAll('&amp;','&')).searchParams
    const code=params.get('work_code')
    check(!w.code||!code||key(w.code)===key(code),'The saved page and its work table have different work codes.')
    w.code||=code||''
    w.name||=params.get('work_name')||''
    w.block||=params.get('block_name')||''
    w.gp||=params.get('panchayat_name')||''
  }
  const options=Array.from(doc.querySelectorAll('select option[selected]'),o=>str(o).match(/^(\d{6,}\/[\w/]+)\s*\$?\s*\((.+)\)$/)).filter(Boolean)
  if(options.length===1){w.code=options[0][1];w.name=options[0][2]}
  w.stage.mb=value('txtMBNo');w.stage.page=value('txtpageno');w.stage.date=dateOf(value('txtMDate'))||w.stage.date
  const dates=value('ddlSelMPeriod').match(/\d\d?\/\d\d?\/\d{4}/g)||[]
  w.stage.from=dateOf(dates[0]);w.stage.to=dateOf(dates[1])
  const mr=str(doc.querySelector('[id$="_tr1mes"]')?.cells?.[1]).split(/total\s*person\s*days?\s*:?/i)
  w.stage.roll=clean(mr[0]);w.stage.days=num(mr[1]||str(doc.querySelector('[id*="person_days" i]')))
  w.stage.engineer=value('txt_eng_name')
  for(const tr of doc.querySelectorAll('tr')){
    const f=tr.querySelector('input[id*="_txt_totalQty" i]')
    if(!f||f.closest('tr')!==tr||tr.cells.length<7)continue
    const val=id=>num(tr.querySelector('input[id$="_'+id+'" i]')?.value)
    const [,code,name,unit]=Array.from(tr.cells,str)
    const total=num(f.value),prev=num(tr.cells[5].querySelector('input')?.value),balance=num(tr.cells[6].querySelector('input')?.value)
    const base={code,name,unit,total,prev:prev||(total&&balance?number(total).minus(number(balance)).toFixed():'')}
    if(/_activity_/i.test(f.id)){
      w.items.push({...activity(),...base,rate:val('txt_unitcost'),un:val('txt_unskilledSoR'),semi:val('txt_semiskilledSoR'),skill:val('txt_skilledSoR'),source:'E-MB'})
    }else if(/_material_/i.test(f.id))w.materials.push({...material(),...base,rate:val('matunitcost')})
  }
  for(const table of doc.querySelectorAll('table')){
    const lines=Array.from(table.rows,r=>Array.from(r.cells,str))
    const activityHeader=/^activitytakenuponmuster(?:r)?oll$/
    const i=lines.findIndex(r=>r.some(c=>activityHeader.test(label(c))||label(c)==='material')&&r.some(c=>label(c)==='quantity'))
    if(i<0)continue
    const h=lines[i].map(label),items=h.some(c=>activityHeader.test(c))
    if(items?w.items.length:w.materials.length)continue
    for(const row of lines.slice(i+1)){
      const get=regex=>row[h.findIndex(col=>regex.test(col))]||''
      const total=num(get(/^quantity$/)),rate=num(get(/^unitprice(inrs)?$/))
      const unit=get(/^(unit|uom|activityunit|unitofmeasurement)$/)
      if(!/^\d+(\.\d+)?$/.test(total))continue
      if(items){
        const name=get(activityHeader)
        if(name)w.items.push({...activity(),code:get(/^(itemcode|activitycode)$/),name,total,prev:'',rate,unit,sanctionAmount:num(get(/^total(inrs)?$/)),source:'Sanction'})
      }else{
        const m=get(/^material$/).match(/^([a-z]*\d+)\s*-\s*(.+)$/i)
        if(!m)continue
        const balance=num(get(/^balancequantity$/))
        const prev=balance?number(total).minus(number(balance)).toFixed():''
        w.materials.push({...material(),code:m[1],name:m[2],total,prev,rate,unit})
      }
    }
  }
  check(w.code||w.items.length,'Open the work detail or populated Measurement Book page and save it as HTML first.')
  w.warnings.push('Saved page only. Check selected work, quantities, dates and rates. Linked documents are not included.')
  return location(w)
}
function validateStage(s){
  check(s.mode==null||['match','new'].includes(s.mode),'Invalid measurement mode.')
  checkLumps(s.lumps)
  check(validDate(s.date),'Invalid valuation date.')
  for(const k of ['present','from','to'])check(blank(s[k])||validDate(s[k]),'Invalid date in the measurement book.')
  for(const k of ['paid','semiPaid','skillPaid','materialPaid','days','wage'])if(!blank(s[k]))number(s[k],k)
}
function checkDimensions(item){
  for(const row of item.estimate){
    check(typeof row.description==='string'&&Array.isArray(row.values)&&row.values.length===5&&row.values.every(v=>typeof v==='string'&&v.length<=90),'Invalid estimate row.')
    let verified=false
    try{verified=!!row.printed&&measure(row.values)?.q.minus(row.printed).abs().lte('0.000051')}catch{}
    row.verified=verified
  }
  for(const row of item.site){
    check(Array.isArray(row)&&row.every(v=>typeof v==='string'),'Invalid site measurement.')
    measure(row)
  }
}
function recorded(v){
  check(typeof v==='string'&&/^-?\d{1,40}(\.\d{1,100})?$/.test(v),'Invalid amount or quantity in the history.')
  return D(v)
}
export function checkWork(w){
  check(w.version===1&&typeof w.id==='string'&&Array.isArray(w.items)&&Array.isArray(w.materials)&&Array.isArray(w.history)&&w.stage&&Array.isArray(w.warnings),'Invalid E-MB work file.')
  for(const k of ['name','code','gram','gp','block'])check(typeof w[k]==='string','Invalid work details.')
  if(!blank(w.sanctionLabour))number(w.sanctionLabour,'Unskilled sanction')
  validateStage(w.stage)
  const ids=new Set(),codes=new Set()
  for(const m of w.materials){
    check(typeof m.code==='string'&&key(m.code)&&!codes.has(key(m.code)),'Duplicate or blank material code. Check the file.')
    codes.add(key(m.code))
    for(const k of ['total','prev','rate'])if(!blank(m[k]))number(m[k],m.code+' '+k)
  }
  for(const a of w.items){
    check(a.id&&!ids.has(a.id)&&typeof a.id==='string'&&Array.isArray(a.estimate)&&Array.isArray(a.site)&&Array.isArray(a.recipe),'Invalid or repeated activity ID.')
    ids.add(a.id)
    for(const field of ['name','code','unit'])check(typeof a[field]==='string','Invalid activity.')
    for(const k of ['total','prev','rate','un','mat','semi','skill','extra','sanctionAmount'])if(!blank(a[k]))number(a[k],a.code+' '+k)
    for(const r of a.recipe){
      check(codes.has(key(r.code)),'Missing material in BOQ.')
      coefficient(r.factor)
    }
    checkDimensions(a)
  }
  check(Array.isArray(w.payments),'Invalid payment records.')
  const identities=new Set()
  for(const p of w.payments){
    const identity=JSON.stringify([p.kind,p.ref,p.date,p.amount,p.voucher,p.period])
    check(['material','unskilled','skilled_semi_combined'].includes(p.kind)&&validDate(p.date)&&p.ref&&!identities.has(identity),'Invalid or repeated payment.')
    identities.add(identity)
    number(p.amount)
  }
  const books=new Set()
  check(Array.isArray(w.matches??[]),'Invalid matched work records.')
  for(const [index,h] of [...w.history,...w.matches??[]].entries()){
    check((index>=w.history.length)===(h.mode==='match'),'Matched quantities must be separate from new work.')
    validateStage(h)
    check(h.id&&!books.has(h.id)&&Array.isArray(h.rows)&&Array.isArray(h.materials)&&Array.isArray(h.warnings),'Invalid or repeated previous valuation.')
    books.add(h.id)
    if(h.work)check(typeof h.work.block==='string'&&key(h.work.code)===key(w.code),'History belongs to a different work.')
    for(const k of ['amount','labour','material','un'])if(!blank(h[k]))recorded(h[k])
    for(const r of h.rows){
      check(ids.has(r.id),'Previous valuation activity not found.')
      const q=recorded(r.q)
      for(const k of ['amount','labour','un','semi','skill','mat','extra','matRate','rate'])if(!blank(r[k]))recorded(r[k])
      if(r.site){
        check(Array.isArray(r.site)&&Array.isArray(r.estimate)&&Array.isArray(r.rates)&&Array.isArray(r.portal),'Invalid valuation measurements.')
        for(const rate of r.rates)if(!blank(rate))number(rate,'Labour rate')
        if(!blank(r.matRate))check(amount(q,r.matRate)===r.mat,'Check the saved material calculation.')
        if(!blank(r.extra))check(!blank(r.mat)&&D(r.extra).gte(0)&&D(r.extra).lte(r.mat),'Invalid material deduction.')
        checkDimensions(r)
        check(summary(r.site).q.eq(q),'Historical quantities do not match the site rows.')
      }
    }
    for(const m of h.materials){
      check(codes.has(key(m.code)),'Missing previous material code.')
      recorded(m.q)
      if(!blank(m.amount))recorded(m.amount)
    }
    if(!h.imported){
      check(h.amount===gross(h.rows,h.lumps)&&h.labour===totalOf(h.rows,'labour')&&(h.material==null||h.material===totalOf(h.materials,'amount')),'The saved valuation totals do not match the rows.')
    }
  }
  return w
}
export async function readWork(file,progress){
  check(file&&file.size<=25*1024*1024,'Select a file under 25 MB.')
  let w
  if(/\.pdf$/i.test(file.name))w=await readPDF(file,progress)
  else if(/\.html?$/i.test(file.name))w=readHTML(await file.text())
  else{
    const data=JSON.parse(await file.text())
    w=data.capture?desktopDraft(data):data.version===1?data:capture(data)
  }
  return checkWork(w)
}
