import {qty,money,prior,remaining,materialBalance,dates,fmtDate,summary,valuation,blank,totalOf,fields,trades,rateNames} from './valuation.mjs'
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
      <div><h1>Measurement book</h1>
      <p>Enter site measurements, check remaining quantities and prepare a bill of work.</p>
      <div class="actions">${btn('create','New work','primary','plus')}${btn('import','Import work','outline','up')}</div>
      <small>SECURE estimate PDF, saved E-File or Measurement Book HTML, Windows draft or backup JSON</small></div>
      <div class="plan"><img src="drawing.svg" alt="Technical drawing showing length, breadth and depth of a concrete footing"></div>
    </section>
    <section class="shelf"><div class="heading"><div><h2>Saved works</h2>
      <p>Anyone using this browser profile can open saved works. Download a backup before clearing site data or changing devices.</p></div>
      ${btn('demo','Explore sample work','subtle','measure')}</div>
      ${saved?'<ul class="works">'+saved+'</ul>':'<div class="empty">'+icon('folder')+'<h3>No saved work on this device</h3><p>Start with a new work or try the example with three activities and a completed valuation.</p></div>'}
    </section>
    <details class="help"><summary>How do I bring work from the portal?</summary>
      <p>With a work selected, save the populated Measurement Book page as HTML, or import a JSON file made with Save draft in E-MB for Windows. A saved E-File can supply work details, but linked documents are separate. Check the work code and all balances after import.</p>
      <p>For a SECURE detailed estimate, use a PDF with selectable text. Attach it to an existing work under Sanction data. Add scanned items manually or use the Windows reader. Files are read on the device. Nothing is sent to the government portal.</p>
    </details>
  </div>`
}
function sanctionView(w){
  const rows=w.items.map((a,i)=>{
    const before=prior(w,a),balance=remaining(w,a)
    return row([i+1,nameCell(a),x(a.unit||'—'),qty(a.total),qty(before),'<b>'+qty(balance)+'</b>',x(a.rate||'—'),...trades.map(k=>x(a[k]||'—')),btn('activity:'+i,'Edit','','edit')],balance?.lt(0)?'warn':'')
  })
  return `<div class="heading"><div><h2>Sanction data</h2><p>Check rates for this work against E-MB. Previous includes the opening quantity and saved valuations.</p></div><div class="actions">
  ${btn('attach','Attach estimate PDF','','up')}${btn('activity','Add activity','primary','plus')}</div></div>
  ${rows.length?grid(['#','Item code & activity','Unit','Sanctioned','Previous','Remaining','Rate ₹','Unskilled ₹','Semi-skilled ₹','Skilled ₹','Action'],rows):emptyAction()}`
}
function valuationView(w,v){
  const s=w.stage
  const measures=w.items.map((a,i)=>{
    const {q,portal}=summary(a.site),r=remaining(w,a),over=r&&q.gt(r)
    const active=v.rows.find(item=>item.id===a.id)
    return row([i+1,nameCell(a),x(a.unit||'—'),'<strong>'+qty(r)+'</strong>',btn('site:'+i,a.site.length?'Edit':'Measure','measure',a.site.length?'edit':'plus','aria-label="Site measurements for '+x(a.code)+'"'),
      '<b>'+qty(q)+'</b>',qty(r?.minus(q)),rs(active?.amount),...portal.map(t=>'<span class="number">'+x(t)+'</span>'),
      btn('activity:'+i,'Rates','link','edit')],over?'warn':(a.site.length?'entered':''))
  })
  const due=s.from||s.to?fmtDate(s.from)+' – '+fmtDate(s.to):''
  return `<div class="heading"><div><h2>Valuation Detailed (2026)</h2><p>${fmtDate(s.date)} · Book ${x(s.mb||'—')} · Page ${x(s.page||'—')} · Muster roll ${x(s.roll||'—')} ${x(due)}</p></div>${btn('stage','Book & payments','','edit')}</div>
  <dl class="metrics">${metric('Current valuation',rs(v.amount))}${metric('Labour',rs(v.labour))}${metric('Listed materials',rs(v.material))}${metric('Unskilled limit',rs(v.max))}${metric('Activities measured',v.rows.length+' / '+w.items.length)}</dl>
  ${!measures.length?emptyAction():`
    <div class="tools"><label class="search">${icon('search')}<input id="find" placeholder="Find item code or activity" aria-label="Find item code or activity"></label>
    <div class="actions">${btn('activity','Activity','plain','plus')}${btn('clear','Clear entries','plain')}${btn('finish','Complete valuation','primary','check')}</div></div>
    ${grid(['#','Item code & activity','Unit','Remaining','Site rows','Quantity','Balance after','Amount',...fields,'Action'],measures,'','quantities')}
    <p id="matches" class="hint">Use Measure for individual rows. No., L, B, D and CF show the equivalent single portal row.</p>
    ${feedback(v)}
    <details class="help"><summary>Labour valuation summary</summary>
    <dl class="metrics">${metric('Unskilled sanction',rs(w.sanctionLabour))}${metric('Previous unskilled',rs(v.previous))}${metric('Sanction remaining',rs(v.labourBalance))}${metric('Wage limit left',rs(v.available))}</dl>
    <dl class="metrics">${metric('Person days',s.days||'—')}${metric('Daily wage',rs(s.wage))}${trades.map((k,i)=>metric(rateNames[i],rs(totalOf(v.rows,k)))).join('')}</dl>
    <p>The wage limit is person days × daily wage. It applies to unskilled labour. Previous amounts cover dated valuations only. A dash means a rate or amount is missing.</p></details>`}
  `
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
  return `<div class="heading"><div><h2>Material components</h2><p>Quantities use each activity’s BOQ per unit and its measured quantity. Confirm rate and unit from E-MB.</p></div>${btn('material','Add material','primary','plus')}</div>
    ${grid(['#','Code','Material','Unit','Total quantity','Remaining','Valuation qty','Rate ₹','Amount','Action'],entries,'No materials. Add a material, then assign its quantity per unit below.')}
    <p class="sum">Listed materials · ${rs(v.material)}</p>
    ${feedback(v)}
    <div class="heading"><div><h2>Bill of quantities</h2><p>Link each activity to the materials it consumes per unit of work.</p></div></div>
    ${grid(['#','Activity','Unit','Materials per unit','Action'],w.items.map((a,i)=>row([i+1,nameCell(a),x(a.unit),'<div class="item">'+x(a.recipe.map(m=>m.code+' × '+m.factor).join(' · ')||(a.noMaterials?'No materials':'Not linked'))+'</div>',btn('recipe:'+i,'Edit BOQ','','layers')])),'Add a sanctioned activity first.')}`
}
function historyView(w){
  const {days,rows}=dates(w)
  return `<div class="heading"><div><h2>Previous valuation summary</h2><p>Each date groups every valuation saved that day. Opening quantities without a date are excluded.</p></div>
    ${days.length?btn('report:history','Export summary','','down'):''}</div>
    ${!days.length?'<div class="empty"><h3>No completed valuations yet</h3><p>Completed work and downloadable reports will appear here.</p>'+btn('tab:valuation','Open valuation','primary','measure')+'</div>':`
    <div class="scroll" tabindex="0"><table class="history"><thead><tr><th rowspan="2">Code</th><th rowspan="2">Activity</th>${days.map(d=>'<th scope="colgroup" colspan="3">'+fmtDate(d)+'</th>').join('')}</tr><tr>${days.map(()=>'<th>Quantity</th><th>Amount ₹</th><th>Labour ₹</th>').join('')}</tr></thead><tbody>
      ${rows.map(r=>row(r.map(x))).join('')}</tbody></table></div>
    <div class="heading"><div><h2>Valuation reports</h2><p>The engineer sheet covers a single valuation. The bill includes all records through the selected date.</p></div></div>
    ${grid(['Valuation date','Book / page','Muster roll','Activities','Amount','Reports'],w.history.map((h,i)=>row([fmtDate(h.date),x((h.mb||'—')+' / '+(h.page||'—')),x(h.roll||'—'),h.rows.length,rs(h.amount),
      '<div class="actions">'+btn('report:note:'+i,'Note sheet')+btn('report:engineer:'+i,'Engineer sheet')+btn('report:bill:'+i,'Bill of work','subtle')+'</div>'])).reverse())}`}
  `
}
export const tabs={sanction:['Sanction data','grid'],valuation:['Valuation','measure'],materials:['Materials & BOQ','layers'],history:['History & reports','clock']}
export function workspace(w,tab,saved){
  const v=valuation(w)
  return `<section class="workhead"><div class="workline">${btn('home','All works','link','back')}<span id="saved">${x(saved)}</span>${btn('backup','Download backup','link','down')}</div>
    <div class="heading"><div><h1>${x(w.name||'Untitled work')} ${w.sample?badge('Sample'):''}</h1><p>${x([w.code,w.gram,w.gp,w.block].filter(Boolean).join('  ·  '))}</p></div>
    ${btn('details','Work details','','edit')}</div>
    <nav class="tabs" aria-label="Work sections">${Object.entries(tabs).map(([k,[label,symbol]])=>btn('tab:'+k,label,'tab',symbol,tab===k?'aria-current="page"':'')).join('')}</nav></section>
    ${w.warnings.length?'<details class="issues"><summary>Check imported data · '+w.warnings.length+' '+(w.warnings.length===1?'note':'notes')+'</summary>'+w.warnings.map(t=>msg(t)).join('')+'</details>':''}
    <section class="panel">${({sanction:sanctionView,valuation:valuationView,materials:materialView,history:historyView})[tab](w,v)}</section>
    <footer>Saved on this device only. Review all entries against E-MB. This workspace does not submit to the portal.</footer>`
}
