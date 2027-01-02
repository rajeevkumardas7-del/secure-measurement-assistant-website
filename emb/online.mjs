import {activity,material,work,blank,number,coefficient,D,key,qty,money,measure,summary,remaining,materialBalance,validateItem,check,valuation,complete,fields,rateNames,trades,fmtDate} from './valuation.mjs'
import {libraryView,workspace,feedback,row,grid,icon,input,btn,msg,metric} from './views.mjs'
import {readWork,checkWork,mergeEstimate} from './import.mjs'
import {esc as x,download,word,report,preview,titles} from './reports.mjs'
import {list,save,example} from './library.mjs'

const $=id=>document.getElementById(id)
const modal=$('editor'), main=$('main'), file=$('file')
const decimal='inputmode="decimal" maxlength="31"', required='required maxlength="250"'
let w,tab='sanction',works=[],dirty=false,editing=false,formAction,attach=false,noticeTimer,saving=false
function notify(text){
  clearTimeout(noticeTimer)
  $('status').textContent=text
  noticeTimer=setTimeout(()=>$('status').textContent='',5000)
}
function problem(e){
  const text=e instanceof Error?e.message:String(e)
  if(modal.open&&$('formError')){
    $('formError').textContent=text
    $('formError').focus()
  }else notify(text)
}
function close(){
  if(saving)return
  if(editing&&!confirm('Discard the changes in this window?'))return
  editing=false;modal.close()
}
function dialog(title,body,submit,apply,cls='',left=''){
  editing=false
  formAction=apply
  modal.className=cls
  modal.innerHTML=`<form id="edit"><div class="dialogHead"><h2 id="modalTitle">${x(title)}</h2>${btn('close','','plain','close','aria-label="Close"')}</div>
    <div class="body">${body}</div>
    <div class="dialogFoot"><p id="formError" role="alert" tabindex="-1"></p>${left}<div class="actions">${btn('close',apply?'Cancel':'Close')}${submit?'<button type="submit" class="primary">'+x(submit)+'</button>':''}</div></div></form>`
  if(!modal.open)modal.showModal()
  modal.querySelector('.body').scrollTop=0
  if(apply)modal.querySelector('input:not([readonly]),textarea,select')?.focus()
}
modal.addEventListener('cancel',e=>{e.preventDefault();close()})
modal.addEventListener('input',()=>{editing=true;$('formError').textContent=''})
modal.addEventListener('submit',async e=>{
  e.preventDefault()
  if(!formAction||saving)return
  const button=e.submitter
  if(button)button.disabled=true
  try{await formAction(Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()])))}
  catch(err){problem(err)}
  finally{if(button)button.disabled=false}
})
window.addEventListener('beforeunload',event=>{
  if(dirty||editing||saving){event.preventDefault();event.returnValue=''}
})
function show(active=tab,reset=false){
  tab=active
  const horizontal=main.querySelector('.quantities')?.parentElement.scrollLeft
  const query=$('find')?.value
  main.innerHTML=workspace(w,tab,dirty?'Unsaved · download a backup':'Saved in this browser')
  for(const table of main.querySelectorAll('.panel>.scroll>table:not(.history)')){
    table.classList.add('cards')
    const header=table.tHead.rows[0].cells
    if(header[0].textContent!=='#')table.classList.add('reportlist')
    for(const row of table.tBodies[0].rows)for(const cell of row.cells)if(cell.colSpan===1)cell.dataset.label=header[cell.cellIndex].textContent
  }
  if(reset)window.scrollTo(0,0)
  else if($('find')&&query){$('find').value=query;filter(query)}
  if(horizontal&&!reset&&main.querySelector('.quantities'))main.querySelector('.quantities').parentElement.scrollLeft=horizontal
}
async function home(){
  if(dirty&&!confirm('This work is not saved. Leave it without a backup?'))return
  w=null;dirty=false
  try{works=await list()}
  catch{works=[];notify('Local storage unavailable. Download backups to keep your work.')}
  main.innerHTML=libraryView(works)
  window.scrollTo(0,0)
}
async function commit(next,active=tab){
  checkWork(next)
  valuation(next)
  let failure=''
  saving=true
  try{await save(next)}
  catch(e){failure=e.message||'Save failed. Download a backup before leaving.'}
  finally{saving=false}
  editing=false;modal.close()
  dirty=!!failure
  w=next
  show(active,active!==tab)
  if(failure)notify(failure)
}
function details(target,isNew=false){
  const isImport=isNew&&target.items.length>0
  const locked=target.history.length>0
  const missingOpening=!locked&&target.items.some(a=>blank(a.prev))&&[...target.items,...target.materials].every(a=>blank(a.prev)||D(a.prev).isZero())
  const html=`${isImport?msg(target.items.length+' activities and '+target.materials.length+' materials found. Check the work code before saving.','notice'):''}
  <div class="formgrid">
  ${input('code','Work code',target.code,required+(locked?' readonly':''))}
  ${input('name','Work name',target.name,'required')}
  ${input('block','Block',target.block)}${input('gp','Gram Panchayat',target.gp)}
  ${input('gram','Village',target.gram)}${input('sanctionLabour','Sanctioned unskilled labour ₹',target.sanctionLabour,decimal)}</div>
  ${missingOpening?'<label class="check"><input type="checkbox" name="unused">This work has no previous measurements. Set missing opening quantities to zero.</label>':''}
  ${msg('Use the same work code as the portal. Work files stay in this browser.')}
  ${target.warnings.length?'<details class="issues"><summary>'+target.warnings.length+' import '+(target.warnings.length===1?'note':'notes')+'</summary>'+target.warnings.map(t=>msg(t)).join('')+'</details>':''}`
  dialog(isNew?'New work':'Work details',html,isNew?'Open work':'Save details',async values=>{
    check(values.name&&values.code,'Work name and code are required.')
    if(isNew&&works.some(a=>key(a.code)===key(values.code))&&!confirm('This work code is already saved. Create a separate copy without changing the original?'))return
    const {unused,...fields}=values
    const next={...structuredClone(target),...fields}
    if(unused&&missingOpening)for(const item of [...next.items,...next.materials])if(blank(item.prev))item.prev='0'
    const p=next.name.split(/\s+-\s+/)
    if(p.length>=3){next.gp||=p[0];next.gram||=p[1]}
    if(isNew){next.id=crypto.randomUUID();delete next.revision;delete next.saved}
    await commit(next,isNew?'sanction':tab)
  })
}
function stageForm(){
  const s=w.stage
  const entry=(k,label,opt=decimal)=>input(k,label,s[k],opt)
  dialog('Measurement book & payments',`<div class="formgrid triple">
    ${entry('date','Valuation date','type="date" required')}${entry('mb','Measurement Book no.','')}${entry('page','Page no.','')}
    ${entry('roll','Muster roll numbers','placeholder="101, 102, 103"')}${entry('from','Period from','type="date"')}${entry('to','Period to','type="date"')}
    ${entry('days','Person days')}${entry('wage','Daily wage ₹')}${entry('present','Presentation date','type="date"')}
    </div>
    <h3>Payments for this valuation</h3>${msg('Record this period only, not cumulative amounts. Leave unknown payments blank. Enter 0 if confirmed unpaid.')}
    <div class="formgrid">${entry('paid','Muster roll amount paid ₹')}${entry('semiPaid','Semi-skilled paid ₹')}${entry('skillPaid','Skilled paid ₹')}${entry('materialPaid','Materials paid ₹')}
      ${entry('progress','Work progress','')}${entry('engineer','Technical assistant','')}</div>
    <label>Remarks<textarea rows="2" name="remarks">${x(s.remarks)}</textarea></label>`,'Save details',async data=>{
      check(!data.from||!data.to||data.from<=data.to,'Period end must follow the start.')
      check(!w.history.some(h=>h.date>data.date),'The date precedes a completed valuation.')
      for(const field of ['paid','semiPaid','skillPaid','materialPaid','wage','days'])if(!blank(data[field]))number(data[field],field)
      await commit({...w,stage:{...s,...data}})
    },'wide')
}
function activityForm(i){
  const a=w.items[i]||activity()
  const locked=w.history.some(h=>h.rows.some(r=>r.id===a.id))
  const fixed=locked?' readonly':''
  dialog(i==null?'Add activity':'Edit activity',`
    ${a.source?msg('Source · '+a.source+'. Check rates against this work’s E-MB page.','notice'):''}
    <div class="formgrid">${input('code','Item code',a.code,required+fixed)}${input('unit','Unit',a.unit,required+fixed)}</div>
    <label>Activity name<textarea name="name" required rows="2" ${fixed}>${x(a.name)}</textarea></label>
    <div class="formgrid triple">
    ${input('total','Sanctioned quantity',a.total,decimal+' required')}${input('prev','Opening quantity used',a.prev,decimal+' required')}${input('rate','Unit rate ₹',a.rate,decimal)}
    ${trades.map((k,j)=>input(k,rateNames[j]+' rate ₹',a[k],decimal)).join('')}</div>
    ${msg('Opening quantity is the quantity already used before the first saved valuation. Enter 0 for a new work. Unavailable rates stay blank.')}`,
    'Save activity',async data=>{
      const item={...a,...data}
      validateItem(item)
      check(remaining(w,item).gte(summary(item.site).q),'Sanctioned quantity is less than previous and current quantities combined.')
      const next=structuredClone(w)
      if(i==null)next.items.push(item)
      else next.items[i]=item
      await commit(next)
    },'wide',i!=null&&!locked?btn('remove:'+i,'Delete','danger','trash'):'')
}
function materialForm(i){
  const m=w.materials[i]||material()
  const locked=i!=null&&(w.items.some(a=>a.recipe.some(r=>key(r.code)===key(m.code)))||w.history.some(h=>h.materials.some(r=>key(r.code)===key(m.code))))
  dialog(i==null?'Add material':'Edit material',`<div class="formgrid">
    ${input('code','Code',m.code,required+(locked?' readonly':''))}${input('name','Material',m.name,required)}
    ${input('unit','E-MB unit',m.unit,required)}${input('rate','E-MB unit price ₹',m.rate,decimal)}
    ${input('total','Total quantity',m.total,decimal)}${input('prev','Opening quantity used',m.prev,decimal+' required')}</div>
    ${msg((m.ref?'PDF reference ₹'+m.ref+'. ':'')+'Use the unit and price for this work in the portal. Check the BOQ units before applying a coefficient.')}`,
    'Save material',async values=>{
      check(values.code&&values.name&&values.unit,'Code, material name and unit are required.')
      check(!w.materials.some((r,j)=>j!==i&&key(r.code)===key(values.code)),'That material code already exists.')
      for(const k of ['rate','total','prev'])if(!blank(values[k]))number(values[k],k)
      if(values.total)check(D(values.total).gte(values.prev),'Opening quantity exceeds total.')
      const next=structuredClone(w),val={...m,...values}
      check(!materialBalance(w,val)?.lt(0),'Total quantity is less than previously used material.')
      if(i==null)next.materials.push(val)
      else next.materials[i]=val
      await commit(next)
    },'',i!=null&&!locked?btn('delmaterial:'+i,'Delete','danger','trash'):'')
}
function recipeForm(i){
  const a=w.items[i]
  const entries=w.materials.map((m,j)=>{
    const factors=a.recipe.filter(r=>key(r.code)===key(m.code))
    return row([x(m.code),'<div class="item">'+x(m.name)+'</div>',x(m.unit),'<input class="factor" name="m'+j+'" aria-label="Quantity of '+x(m.code)+'" value="'+(factors.length?factors.reduce((s,c)=>s.plus(c.factor),D(0)).toFixed():'')+'" '+decimal+'>'])
  })
  dialog('BOQ · '+a.code,msg(a.name)+msg('For each material, enter the quantity needed for one '+a.unit+' of the activity. Use negative quantities for replacements. Leave other materials blank.')+grid(['Code','Material','Unit','Per unit'],entries,'Create materials first using Add material.')+
    '<label class="check"><input name="none" type="checkbox" '+(a.noMaterials?'checked':'')+'>This activity uses no materials.</label>',
    'Save BOQ',async values=>{
      const next=structuredClone(w)
      const recipe=[]
      w.materials.forEach((m,j)=>{
        const factor=values['m'+j]
        if(factor&&!coefficient(factor).isZero())recipe.push({code:m.code,factor})
      })
      check(!(values.none&&recipe.length),'Clear material quantities to mark this as labour only.')
      Object.assign(next.items[i],{recipe,noMaterials:!!values.none})
      await commit(next)
    },'wide')
}
function siteForm(i){
  const a=w.items[i], available=remaining(w,a)
  const estimateRows=a.estimate.map((r,index)=>row([
    btn('take:'+index,'','measure','plus','aria-label="Copy estimate row '+(index+1)+' to site" title="Add to site measurements"'),
    '<span class="desc">'+x(r.description||'—')+'</span>',...r.values.map(x),x(r.printed||'—')
  ],r.verified?'':'warn'))
  const html=`<p class="description">${x(a.name)} · <b>${qty(available)} ${x(a.unit)} remaining</b></p>
    <div class="compare">
      <section><div class="heading"><h3>Estimate measurements</h3>${badgeCount(a.estimate.length)}</div>
      ${grid(['Add','Description',...fields,'Printed qty'],estimateRows,'No estimate attached. You can enter site measurements directly.','estimate')}
      ${msg('Use + to copy a row without changing the estimate. Yellow rows need checking. Deductions use a negative No.')}</section>
      <section><div class="heading"><h3>Site measurements</h3>${btn('addrow','Add row','subtle','plus')}</div>
      <div class="scroll"><table class="measurements"><thead><tr>${[...fields,'Quantity',''].map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody id="lines"></tbody></table></div>
      ${msg('Blank dimensions multiply by 1. A completely blank row is ignored. Expressions such as (6+5)/2 are supported.')}
      </section>
    </div>
    <div class="equivalent"><h3>Single portal row</h3><dl id="equivalent" class="metrics"></dl><p id="qtyIssue" role="status"></p></div>`
  const read=()=>[...$('lines').rows].map(tr=>[...tr.querySelectorAll('input')].map(e=>e.value.trim()))
  const calculate=()=>{
    const values=read()
    let invalid=''
    for(const [j,valuesRow] of values.entries()){
      const cell=$('lines').rows[j].querySelector('.calculated')
      try{cell.textContent=qty(measure(valuesRow)?.q);cell.parentElement.classList.remove('warn')}
      catch(e){cell.textContent='Check';cell.parentElement.classList.add('warn');invalid||='Row '+(j+1)+' · '+e.message}
    }
    const display=$('equivalent')
    if(invalid)display.replaceChildren()
    else{
      const {q,portal}=summary(values)
      display.innerHTML=fields.map((f,j)=>metric(f,portal[j]||'—')).join('')+metric('Quantity',qty(q))+metric('After entry',qty(available?.minus(q)))
      if(q.lt(0))invalid='The net quantity cannot be negative.'
      else if(available&&q.gt(available))invalid='The quantity exceeds the remaining '+qty(available)+' '+a.unit+'.'
    }
    $('qtyIssue').textContent=invalid
    return invalid
  }
  const insert=(values=Array(5).fill(''),focus=false)=>{
    const tr=$('lines').insertRow()
    fields.forEach((f,j)=>{
      const el=document.createElement('input')
      el.type='text';el.setAttribute('aria-label',f);el.setAttribute('autocomplete','off')
      el.value=values[j];el.maxLength=90
      const cell=tr.insertCell()
      cell.dataset.label=f
      cell.append(el)
    })
    const quantity=tr.insertCell()
    quantity.className='calculated';quantity.dataset.label='Quantity'
    tr.insertCell().innerHTML=btn('drop','','plain','trash','aria-label="Delete site row"')
    if(focus){tr.querySelector('input').focus();editing=true;calculate()}
  }
  dialog('Site measurements · '+a.code,html,'Apply measurements',async()=>{
    const reason=calculate()
    check(!reason,reason)
    const next=structuredClone(w)
    next.items[i].site=read().filter(line=>line.some(Boolean))
    await commit(next)
  },'compareModal')
  for(const line of a.site.length?a.site:[Array(5).fill('')])insert(line)
  calculate()
  $('lines').oninput=calculate
  $('edit').addEventListener('click',event=>{
    const button=event.target.closest('button[data-act]')
    if(!button)return
    const [act,j]=button.dataset.act.split(':')
    if(act==='take'){
      const r=a.estimate[Number(j)]
      if(!r.verified&&!confirm('The printed quantity and dimensions need review. Copy these dimensions to check them?'))return
      const empty=read().findIndex(line=>line.every(blank))
      if(empty===-1)insert(r.values,true)
      else{
        const inputs=$('lines').rows[empty].querySelectorAll('input')
        inputs.forEach((el,k)=>el.value=r.values[k]);inputs[0].focus()
        editing=true;calculate()
      }
    }
    if(act==='drop'){
      button.closest('tr').remove()
      if(!$('lines').rows.length)insert()
      editing=true;calculate()
    }
    if(act==='addrow')insert(undefined,true)
  })
}
function badgeCount(n){return '<span class="tag">'+n+(n===1?' row':' rows')+'</span>'}
function finish(){
  const current=valuation(w)
  if(current.issues.length){
    dialog('Check the valuation',feedback(current)+msg('Correct these entries before completing.'))
    return
  }
  dialog('Complete valuation',`<h3>${x(w.name)}</h3><dl class="metrics">${metric('Date',fmtDate(current.date))}${metric('Activities',current.rows.length)}${metric('Amount ₹',money(current.amount))}</dl>
    ${feedback(current)}
    ${!current.mb||!current.page||!current.roll?msg('Book, page or muster roll details are missing. The note sheet will leave them blank.','warning'):''}
    ${msg('This saves a dated record and clears the current measurements for the next valuation. No portal data will change.')}
    <label class="check"><input type="checkbox" required> I have checked the quantities, balances and rates for this work.</label>`,
  'Complete & view reports',async()=>{
    const next=structuredClone(w)
    complete(next)
    await commit(next,'history')
    if(!dirty)openReport('note',w.history.length-1)
  })
}
let currentReport
function openReport(type,i){
  const h=w.history[i]
  const doc=report(w,type,h)
  const options=['note','engineer','bill'].map(k=>btn('report:'+k+':'+i,titles[k],type===k?'subtle':'', '',type===k?'aria-pressed="true"':'')).join('')
  dialog(titles[type],(h?'<div class="actions reportNav">'+options+'</div>':'')+
    '<article class="paper">'+preview(doc)+'</article>','',null,'report',
    '<div class="actions">'+btn('word','Word (.docx)','','down')+btn('print','Print / Save PDF','primary','file')+'</div>')
  currentReport=doc
}
function backup(record){
  const blob=new Blob([JSON.stringify(record)],{type:'application/json'})
  download(blob,'EMB-'+record.code+'.json')
  notify('Backup prepared. Keep this file private.')
}
function filter(q){
  let count=0
  for(const r of main.querySelectorAll('.quantities tbody tr')){
    r.hidden=!key(r.cells[1].textContent).includes(key(q))
    if(!r.hidden)count++
  }
  $('matches').textContent=q?count+' matching activities':'Use Measure for individual rows. No., L, B, D and CF show the equivalent single portal row.'
}
main.addEventListener('input',e=>{if(e.target.id==='find')filter(e.target.value)})
file.onchange=async()=>{
  const selected=file.files[0]
  if(!selected)return
  file.value=''
  const existing=attach
  if(existing&&!/\.pdf$/i.test(selected.name)){notify('Select a SECURE detailed estimate PDF.');return}
  dialog('Reading file','<progress id="reading" aria-label="Reading file"></progress><p id="pageCount">Reading on this device…</p>')
  const progress=$('reading')
  try{
    const incoming=await readWork(selected,(n,count)=>{
      if(!progress.isConnected||!modal.open)throw Error('Import cancelled.')
      progress.max=count;progress.value=n
      $('pageCount').textContent='Page '+n+' of '+count
    })
    if(!progress.isConnected||!modal.open)return
    if(!existing){details(incoming,true);return}
    if(!w.items.length){
      dialog('Use estimate activities',msg('Import '+incoming.items.length+' activities from this estimate? Review the work code, units and balances before measuring.'),'Import activities',async()=>{
        check(!incoming.code||key(incoming.code)===key(w.code),'Work codes differ. Use a PDF for the current work.')
        const extra=incoming.materials.filter(m=>!w.materials.some(old=>key(old.code)===key(m.code)))
        await commit({...w,items:incoming.items,materials:[...w.materials,...extra],warnings:[...w.warnings,...incoming.warnings]})
      })
      return
    }
    const next=structuredClone(w)
    const count=mergeEstimate(next,incoming)
    dialog('Attach estimate',msg(count+' of '+incoming.items.length+' activities matched. Existing estimate rows and BOQ links for matching activities will be replaced. Your site entries and E-MB rates will stay unchanged.')+
      msg('PDF work · '+(incoming.code||'No code detected')+' · '+incoming.name,'notice')+next.warnings.map(t=>msg(t)).join(''),'Attach PDF data',()=>commit(next))
  }catch(e){if(modal.open&&progress.isConnected)dialog('Could not import',msg(e.message,'warning')+msg('Check the file format. Your saved works have not changed.'))}
}
async function handle(button){
  if(saving)return
  const [action,arg,index]=button.dataset.act.split(':')
  const i=arg===undefined?null:Number(arg)
  switch(action){
    case 'close':close();break
    case 'create':details(work(),true);break
    case 'home':await home();break
    case 'open':w=works[i];show('valuation',true);break
    case 'demo':{
      const old=works.find(item=>item.sample)
      if(old){w=old;show('valuation',true)}
      else await commit(example(),'valuation')
      break
    }
    case 'delete':
      if(confirm('Delete “'+works[i].name+'” and its valuations from this browser? Download a backup first if you need them.')){
        await save(works[i],true);await home()
      }
      break
    case 'backup':backup(i==null?w:works[i]);break
    case 'details':details(w);break
    case 'activity':activityForm(i);break
    case 'material':materialForm(i);break
    case 'recipe':recipeForm(i);break
    case 'site':siteForm(i);break
    case 'stage':stageForm();break
    case 'tab':show(arg,true);break
    case 'remove':
    case 'delmaterial':{
      if(!confirm('Remove this entry and its current measurements?'))return
      const next=structuredClone(w)
      next[action==='remove'?'items':'materials'].splice(i,1)
      await commit(next);break
    }
    case 'clear':{
      if(!confirm('Clear all current site rows? Saved valuations and estimate rows will be kept.'))return
      const next=structuredClone(w)
      for(const a of next.items)a.site=[]
      await commit(next);break
    }
    case 'finish':finish();break
    case 'attach':
    case 'import':attach=action==='attach';file.accept=attach?'.pdf':'.pdf,.htm,.html,.json';file.click();break
    case 'report':openReport(arg,Number(index));break
    case 'word':download(new Blob([word(currentReport)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),currentReport.title+' '+w.code+'.docx');break
    case 'print':{
      const title=document.title
      $('printing').innerHTML=preview(currentReport)
      document.title=currentReport.title+' '+w.code
      modal.close()
      try{window.print()}finally{document.title=title;modal.showModal()}
      break
    }
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-act]')
  if(button)handle(button).catch(problem)
})
home()
