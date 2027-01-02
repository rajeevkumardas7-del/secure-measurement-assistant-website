import {qty,money,prior,remaining,materialBalance,dates,fmtDate,summary,valuation,blank,totalOf,fields,trades,rateNames} from './valuation.mjs'
import {matching,bills,D} from './valuation.mjs'
import {dataTable,categoryBill,records,lumpLabel,dateLabel,modeName} from './tables.mjs'
import {esc as x} from './reports.mjs'

const marks={
  plus:'M12 5v14M5 12h14',up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  down:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',arrow:'M3 12h17m-6-6 6 6-6 6',
  back:'M21 12H4m6-6-6 6 6 6',close:'m6 6 12 12M6 18 18 6',
  check:'m4 12 5 5L20 6',edit:'m4 16 13-13 4 4L8 20H4zm10-10 4 4',
  folder:'M3 5h7l3 3h8v12H3zM3 10h18',file:'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h5',
  measure:'M3 15 15 3l6 6L9 21zM12 6l3 3m-6 0 2 2m-5 1 3 3',
  clock:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0m9-5v5l4 2',trash:'M4 6h16m-14 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  layers:'m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  grid:'M3 4h18v16H3zM3 10h18M9 4v16M3 15h18',copy:'M8 8h13v13H8zM4 15H3V3h12v1',
  search:'M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0m12 5 6 6'
}
export const icon=k=>marks[k]?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[k]+'"/></svg>':''
export function btn(action,label,cls='',symbol='',attributes=''){
  return '<button type="button" class="'+cls+'" data-act="'+action+'" '+attributes+'>'+icon(symbol)+x(label)+'</button>'
}
export function input(k,label,value='',opt=''){
  return '<label>'+x(label)+'<input name="'+k+'" value="'+x(value)+'" '+opt+'></label>'
}
export const row=(values,cls='')=>'<tr class="'+cls+'">'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>'
export function grid(cols,rows,empty='No entries yet.',cls=''){
  return '<div class="scroll" tabindex="0"><table class="'+cls+'"><thead><tr>'+cols.map(c=>'<th scope="col">'+x(c)+'</th>').join('')+'</tr></thead><tbody>'+(rows.join('')||'<tr><td class="empty" colspan="'+cols.length+'">'+x(empty)+'</td></tr>')+'</tbody></table></div>'
}
const rs=n=>blank(n)?'—':'₹'+money(n).replace(/\B(?=(\d{2})*\d{3}\.)/g,',')
export const metric=(k,v)=>'<div><dt>'+x(k)+'</dt><dd>'+x(v)+'</dd></div>'
export const msg=(s,cls='hint')=>'<p class="'+cls+'">'+x(s)+'</p>'
const nameCell=a=>'<div class="item"><strong>'+x(a.code||'Code needed')+'</strong><span>'+x(a.name)+'</span></div>'
const badge=t=>'<span class="tag">'+x(t)+'</span>'
const emptyAction=()=>'<div class="empty"><h3>Set up the sanctioned activities</h3><p>Enter an activity or read a SECURE estimate PDF to get started.</p><div class="actions">'+btn('activity','Add activity','primary','plus')+btn('attach','Read estimate PDF','','up')+'</div></div>'

export function libraryView(works){
  const saved=works.map((w,i)=>`<li>
    <button data-act="open:${i}" class="work-link">${icon('folder')}<span><b>${x(w.name||'Untitled work')}</b><small>${x(w.code||'Code pending')} · ${w.items.length} ${w.items.length===1?'activity':'activities'} · ${w.history.length} completed</small></span>
    <time>${x(new Date(w.saved).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}))}</time>${icon('arrow')}</button>
    ${btn('backup:'+i,'','plain','down','aria-label="Download work backup" title="Download backup"')}
    ${btn('delete:'+i,'','plain','trash','aria-label="Delete local work" title="Delete from this browser"')}</li>`).join('')
  return `<div class="start">
    <section class="cover">
      <div><span class="eyebrow">SECURE &nbsp; / &nbsp; E-MB</span><h1>Work valuation</h1>
      <p>Open a public E-File or import an estimate PDF. Check previous quantities, measure work and prepare bills.</p>
      <div class="actions">${btn('create','New work','primary','plus')}${btn('import','Import work','outline','up')}</div>
      <small>New work opens the Chhattisgarh E-File search. Import work reads a SECURE estimate PDF on this device.</small></div>
      <div class="plan"><img src="drawing.svg" alt="Technical drawing showing length, breadth and depth of a concrete footing"></div>
    </section>
    <section class="shelf"><div class="heading"><div><h2>Saved works</h2>
      <p>Anyone using this browser profile can open saved works. Download a backup before clearing site data or changing devices.</p></div>
      <div class="actions">${btn('restore','Import saved file','','folder')}${btn('demo','Explore sample work','subtle','measure')}</div></div>
      ${saved?'<label class="codepicker">Select a work code<select id="chooseWork"><option value="">Choose a saved work</option>'+works.map((w,i)=>'<option value="'+i+'">'+x(w.code+' · '+w.name)+'</option>').join('')+'</select></label>':''}
      ${saved?'<ul class="works">'+saved+'</ul>':'<div class="empty">'+icon('folder')+'<h3>No saved work on this device</h3><p>Start with a new work or try the example with three activities and a completed valuation.</p></div>'}
    </section>
    <details class="help"><summary>How do I bring work from the portal?</summary>
      <p>Choose <b>New work</b> and copy the full work code or detail link from E-File. Return here and paste it. Only the work code is used for public lookup. If the government site declines a server lookup, use the <a href="SECURE-EFile-Helper.exe" download>Windows E-File helper</a> to read the public report on your PC.</p>
      <p><b>Import saved file</b> accepts a work backup, a helper file, a Windows draft or a saved report. With a work selected, save the populated Measurement Book page as HTML, or import a JSON file made with Save draft in E-MB for Windows. A saved E-File can supply work details, but linked documents are separate. Check the work code and all balances after import.</p>
      <p>For a SECURE detailed estimate, use a PDF with selectable text. Attach it to an existing work under Sanction detail. Add scanned items manually or use the Windows reader. Files are read on the device. The website never submits measurements to the portal.</p>
    </details>
  </div>`
}
export function downloads(kind,i){
  const suffix=':'+kind+(i==null?'':':'+i)
  return '<span class="downloads">'+btn('xlsx'+suffix,'Excel','','down','aria-label="Download Excel"')+btn('pdf'+suffix,'PDF','','file','aria-label="Download PDF"')+'</span>'
}
const rate=v=>blank(v)?'—':v==='Varies'?v:D(v).toDecimalPlaces(10).toFixed()
function ledger(t,actions){
  const labels=t.groups||[],grouped=labels.length>0
  const header=t.cols.map((c,i)=>'<th scope="col" '+(grouped&&i<3?'rowspan="2"':'')+'>'+x(c)+'</th>')
  const heads=grouped?header.slice(0,3).join('')+labels.map((name,i)=>'<th scope="colgroup" id="day'+i+'" colspan="9">'+x(name)+'</th>').join('')+'</tr><tr>'+header.slice(3).join(''):header.join('')
  const line=(values,j,total=false)=>{
    const cells=values.map((v,i)=>{
      if(i===1)return '<div class="item">'+x(v)+'</div>'
      if(!t.numbers.includes(i)||total&&v==='')return x(v)
      const c=t.cols[i]
      return x(/rate/i.test(c)?rate(v):/₹/.test(c)?money(v):qty(v))
    })
    if(actions)cells.push(total?'':actions(j))
    return row(cells,total?'total':'')
  }
  const body=t.rows.map((r,i)=>line(r,i)).join('')
  const totals=t.summary?.map(r=>line(r,0,true)).join('')||''
  return '<div class="scroll ledger" tabindex="0" role="region" aria-label="'+x(t.title)+'"><table class="matrix '+(grouped?'byDate':'')+'"><thead><tr>'+heads+(actions?'<th>Action</th>':'')+'</tr></thead><tbody>'+body+'</tbody><tfoot>'+totals+'</tfoot></table></div>'
}
function sanctionView(w,v){
  const t=dataTable(w,'sanction',v)
  const attached=w.items.filter(a=>a.estimate.length).length
  return `<div class="heading"><div><h2>Sanction detail</h2><p>${w.items.length} items · ${attached} matched to estimate measurements</p></div>
    <div class="actions">${t.rows.length?downloads('sanction'):''}${btn('activity','Add activity','','plus')}${btn('attach','Import work PDF','primary','up')}</div></div>
    ${t.rows.length?ledger(t,i=>btn('activity:'+i,'Edit rates','link','edit'))+msg(t.note):emptyAction()}`
}
function past(w,v,grouped=false){
  const kind=grouped?'muster':'previous',t=dataTable(w,kind,v)
  const picker=t.groups?.length?'<label class="datepicker">Go to date<select id="dateJump">'+t.groups.map((label,i)=>'<option value="'+i+'">'+x(label.split('Valuation date ').at(-1))+'</option>').join('')+'</select></label>':''
  return `<div class="heading"><div><h2>${t.title}</h2><p>${grouped?t.groups.length+' valuation dates · '+w.history.length+' records':'Sanctioned items with their cumulative quantities and cost by component.'}</p></div>
    <div class="actions">${picker}${t.rows.length?downloads(kind):''}</div></div>
    ${t.rows.length?ledger(t)+msg(t.note):msg(grouped?'No dated measurement books. Undated opening quantities appear under Previous valuation detail.':'Add a work or attach an estimate first.','notice')}`
}
function valuationView(w,v){
  const s=w.stage,match=matching(w),lumps=s.lumps||[]
  const measures=w.items.map((a,i)=>{
    const {q,portal}=summary(a.site),r=remaining(w,a),before=prior(w,a),goal=match?before:r
    const active=v.rows.find(item=>item.id===a.id)
    return row([i+1,nameCell(a),x(a.unit||'—'),qty(a.total),qty(before),'<strong>'+qty(r)+'</strong>',btn('site:'+i,a.site.length?'Edit':'Measure','measure',a.site.length?'edit':'plus','aria-label="Site measurements for '+x(a.code)+'"'),
      '<b>'+qty(q)+'</b>',qty(goal?.minus(q)),rs(active?active.amount:0),...portal.map(t=>'<span class="number">'+x(t)+'</span>'),
      btn('activity:'+i,'Rates','link','edit')],goal&&q.gt(goal)?'warn':(a.site.length?'entered':''))
  })
  const due=s.from||s.to?fmtDate(s.from)+' – '+fmtDate(s.to):''
  const choice=(mode,title)=>btn('mode:'+mode,title,'','','aria-pressed="'+(v.mode===mode)+'"')
  const opts=w.items.map((a,i)=>'<option value="'+i+'">'+x((i+1)+'. '+(a.code||'—')+' · '+a.name)+'</option>').join('')
  return `<div class="heading"><div><h2>Manual valuation</h2><p>${fmtDate(s.date)} · Book ${x(s.mb||'—')} · Page ${x(s.page||'—')} · Muster roll ${x(s.roll||'—')} ${x(due)}</p></div><div class="actions">${btn('stage','Book & payments','','edit')}${measures.length||lumps.length?downloads('manual'):''}</div></div>
  <div class="mode"><div role="group" aria-label="Valuation mode">${choice('match','Match previous work')}${choice('new','New quantity')}</div>
    ${msg(match?'Match the recorded quantity for each item you select. Completing this check leaves the sanction balance unchanged.':'Enter new quantities within the remaining sanction. Completion adds them to the work history.')}</div>
  <dl class="metrics">${metric('Total valuation',rs(v.amount))}${metric('Labour including trades',rs(v.labour))}${metric('Gross materials',rs(totalOf(v.rows,'mat')))}${metric('Lump sums',rs(totalOf(lumps,'amount')))}${metric('Items measured',v.rows.length+' / '+w.items.length)}</dl>
  ${!measures.length?emptyAction():`
    <div class="tools"><label class="selector">Select an item code<select id="itemSelect"><option value="">Choose an activity to measure</option>${opts}</select></label>
    <label class="search">${icon('search')}<input id="find" placeholder="Find item code or activity" aria-label="Find item code or activity"></label>
    ${btn('clear','Clear entries','plain')}</div>
    ${grid(['#','Item code & name','Unit','Sanctioned','Previous','Remaining','Site rows','Engineer qty',match?'To match':'Balance after','Amount',...fields,'Action'],measures,'','quantities')}
    <p id="matches" class="hint">Use Measure for individual rows. No., L, B, D and CF show the equivalent single portal row.</p>`}
    <div class="lumps"><div class="heading"><div><h3>Lump sums</h3><p>No item code required. Assign each amount to one bill or the overall total.</p></div>${btn('lump','Add lump sum','subtle','plus')}</div>
    ${lumps.map((l,i)=>'<div class="allocation"><b>'+x(l.description)+'</b><span>'+x(lumpLabel(l))+'</span><strong>'+rs(l.amount)+'</strong>'+btn('lump:'+i,'Edit','link','edit')+'</div>').join('')}</div>
    ${feedback(v)}
    <div class="finish"><b>Gross valuation &nbsp; ${rs(v.amount)}</b>${btn('finish','Complete valuation','primary','check')}</div>
    <details class="help"><summary>Labour valuation summary</summary>
    <dl class="metrics">${metric('Unskilled sanction',rs(w.sanctionLabour))}${metric('Previous unskilled',rs(v.previous))}${metric('Sanction remaining',rs(v.labourBalance))}${metric('Wage limit left',rs(v.available))}</dl>
    <dl class="metrics">${metric('Person days',s.days||'—')}${metric('Daily wage',rs(s.wage))}${trades.map((k,i)=>metric(rateNames[i],rs(totalOf(v.rows,k)))).join('')}</dl>
    <p>The wage limit is person days × daily wage for new unskilled labour. Previous amounts cover dated valuations only. A dash means a rate or amount is missing.</p></details>`
}
export function feedback(v){
  return (v.issues.length?msg(v.issues.join(' '),v.rows.length?'warning':'hint'):'')+
    (v.warnings.length?'<details class="issues"><summary>Review rates and BOQ · '+v.warnings.length+'</summary>'+v.warnings.map(s=>msg(s)).join('')+'</details>':'')
}
function materialView(w,v){
  const entries=w.materials.map((m,i)=>{
    const current=v.materials.find(r=>r.code===m.code)
    const balance=materialBalance(w,m)
    return row([i+1,x(m.code),'<div class="item">'+x(m.name)+'</div>',x(m.unit||'—'),qty(m.total),'<b>'+qty(balance)+'</b>',qty(current?.q??0),x(m.rate||'—'),rs(current?current.amount:0),btn('material:'+i,'Edit','','edit')])
  })
  return `<div class="heading"><div><h2>Material components</h2><p>Quantities use each activity’s BOQ per unit and its measured quantity. Confirm rate and unit from E-MB.</p></div><div class="actions">${entries.length?downloads('materials'):''}${btn('material','Add material','primary','plus')}</div></div>
    ${grid(['#','Code','Material','Unit','Total quantity','Remaining','Valuation qty','Rate ₹','Amount','Action'],entries,'No materials. Add a material, then assign its quantity per unit below.')}
    <p class="sum">Listed materials · ${rs(v.material)}</p>
    ${feedback(v)}
    <div class="heading"><div><h2>Bill of quantities</h2><p>Link each activity to the materials it consumes per unit of work.</p></div>${w.items.length?downloads('boq'):''}</div>
    ${grid(['#','Activity','Unit','Materials per unit','Action'],w.items.map((a,i)=>row([i+1,nameCell(a),x(a.unit),'<div class="item">'+x(a.recipe.map(m=>m.code+' × '+m.factor).join(' · ')||(a.noMaterials?'No materials':'Not linked'))+'</div>',btn('recipe:'+i,'Edit BOQ','','layers')])),'Add a sanctioned activity first.')}`
}
export function billView(h,i){
  const options=Object.entries(bills).map(([k,name])=>{
    const t=categoryBill(h,k)
    const detail=k==='mat'?'Gross '+rs(t.gross)+' · Less extra charges '+rs(t.extra):''
    return `<section class="bill"><div><h3>${name} bill</h3><p>${x(detail)}</p>${t.net==null?msg('Incomplete · verify rates and deductions.','warning'):''}</div><b>${rs(t.net)}</b>${downloads(k,i)}</section>`
  })
  const excluded=(h.lumps||[]).filter(l=>l.bill==='overall')
  return `<h3>${x(h.work?.name)}</h3>${msg(dateLabel(h))}
    <div class="billList">${options.join('')}</div>
    ${excluded.length?msg('Included only in the overall valuation · '+excluded.map(l=>l.description+' '+rs(l.amount)).join(', '),'notice'):''}
    ${msg('Gross valuation '+rs(h.amount)+'. The material bill deducts extra charges. Component amounts are rounded to paise.')}
    ${h.mode==='match'?msg('This is a reconciliation of recorded work. Verify earlier payments before using the bills.','notice'):''}
    <div class="actions reportNav">${btn('report:engineer:'+i,'Engineer sheet','','file')}${btn('report:note:'+i,'Note sheet','','file')}</div>`
}
function historyView(w){
  const entries=records(w)
  return `<div class="heading"><div><h2>History &amp; reports</h2><p>Matched work stays separate from dated quantities. Bills are available for completed manual valuations.</p></div>
    <div class="actions">${w.history.length?btn('report:history','Date summary','','clock'):''}${entries.length?downloads('reports'):''}</div></div>
    ${!entries.length?'<div class="empty"><h3>No completed valuations yet</h3>'+btn('tab:valuation','Open manual valuation','primary','measure')+'</div>':
    grid(['Date','Record','Book / page','Muster roll','Activities','Gross amount','Reports'],entries.map((h,i)=>row([fmtDate(h.date),badge(modeName(h)),x((h.mb||'—')+' / '+(h.page||'—')),x(h.roll||'—'),h.rows.length,rs(h.amount),
      '<div class="actions">'+(!h.imported?btn('bills:'+i,'Four bills','primary','down'):'')+btn('report:note:'+i,'Note sheet')+btn('report:engineer:'+i,'Engineer sheet')+(h.mode==='match'?'':btn('report:bill:'+i,'Bill of work','subtle'))+'</div>'])))}`
}
export const tabs={sanction:['Sanction detail','grid'],previous:['Previous valuation detail','clock'],muster:['Muster roll wise valuation','layers'],valuation:['Manual valuation','measure'],materials:['Materials & BOQ','layers'],history:['History & reports','file']}
export function workspace(w,tab,saved){
  const v=valuation(w)
  return `<section class="workhead"><div class="workline">${btn('home','All works','link','back')}<span id="saved">${x(saved)}</span>${btn('backup','Download backup','link','down')}</div>
    <div class="heading"><div><h1>${x(w.name||'Untitled work')} ${w.sample?badge('Sample'):''}</h1><p>${x([w.code,w.gram,w.gp,w.block].filter(Boolean).join('  ·  '))}</p></div>
    <div class="actions">${tab!=='sanction'?btn('attach','Import work PDF','subtle','up'):''}${btn('details','Work details','','edit')}</div></div>
    <nav class="tabs" aria-label="Work sections">${Object.entries(tabs).map(([k,[label,symbol]])=>btn('tab:'+k,label,'tab',symbol,tab===k?'aria-current="page"':'')).join('')}</nav></section>
    ${w.warnings.length?'<details class="issues"><summary>Check imported data · '+w.warnings.length+' '+(w.warnings.length===1?'note':'notes')+'</summary>'+w.warnings.map(t=>msg(t)).join('')+'</details>':''}
    <section class="panel">${({sanction:sanctionView,previous:past,muster:(w,v)=>past(w,v,true),valuation:valuationView,materials:materialView,history:historyView})[tab](w,v)}</section>
    <footer>Saved on this device only. Review all entries against E-MB. This workspace does not submit to the portal.</footer>`
}
