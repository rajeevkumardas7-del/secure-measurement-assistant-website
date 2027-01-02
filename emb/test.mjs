// Run with node --test emb/test.mjs. No user files or portal connections.
import test from 'node:test'
import assert from 'node:assert/strict'
import {work,activity,measure,summary,remaining,valuation,complete,dates,bill,expression,fmtDate} from './valuation.mjs'
import {example} from './library.mjs'
import {checkWork,capture,mergeEstimate,estimate,readWork} from './import.mjs'
import {report,preview,word} from './reports.mjs'
import {unzipSync,strFromU8} from './vendor/fflate.mjs'

test('expressions are retained and blanks, zeros and deductions differ',()=>{
  const values=['','(6+5)/2','','2','']
  assert.equal(summary([values]).q.toString(),'11')
  assert.deepEqual(summary([values]).portal,values)
  assert.equal(measure(['','','','','']),null)
  assert.equal(measure(['0','4','','','']).q.toString(),'0')
  assert.equal(expression('3×(5−2)÷2').toString(),'4.5')
  for(const bad of ['1/0','(2+3','4;alert(1)','2 3','1e98'])assert.throws(()=>expression(bad))
  assert.throws(()=>measure(['1','-2','','','']))
  const r=summary([['1','5','2','',''],['-1','3','2','','']])
  assert.equal(r.q.toString(),'4')
  assert.ok(measure(r.portal).q.eq(4))
})
test('one portal row preserves measured volume and material quantity',()=>{
  const w=example(),v=valuation(w)
  assert.deepEqual(v.issues,[])
  assert.equal(v.rows[0].q,'2.424')
  assert.ok(measure(v.rows[0].portal).q.minus(v.rows[0].q).abs().lte('0.0000001'))
  assert.equal(v.materials.find(m=>m.code==='0367').q,'0.53328')
  assert.equal(v.amount,'12949.01')
  assert.equal(v.labour,'2038.10')
  assert.equal(v.material,'6620.71')
  assert.equal(v.max,'4200.00')
})
test('repeat codes have separate balances and same-day history groups dates',()=>{
  const w=example(),a=w.items[2]
  const duplicate={...structuredClone(a),id:crypto.randomUUID(),site:[]}
  w.items.push(duplicate)
  complete(w)
  assert.equal(remaining(w,a).toString(),'2.886')
  assert.equal(remaining(w,duplicate).toString(),'5.31')
  assert.equal(a.site.length,0)
  duplicate.site=[['1','','','','']]
  w.stage.date='2026-10-08'
  complete(w)
  assert.deepEqual(dates(w).days,['2026-09-30','2026-10-08'])
  assert.equal(dates(w).rows[3][2],'0.0000')
  assert.equal(dates(w).rows[3][5],'1.0000')
  assert.equal(w.history[1].rows[0].site.length,2)
  assert.equal(bill(w,'2026-09-30').list.length,1)
  assert.equal(bill(w,'2026-10-08').list.length,3)
})
test('invalid balances and wage overruns cannot clear a draft',()=>{
  for(const change of [w=>w.items[2].prev='',w=>w.items[2].prev='4',w=>w.stage.days='1',w=>w.sanctionLabour='100',w=>w.materials[0].total='0.1']){
    const w=example()
    change(w)
    assert.throws(()=>complete(w))
    assert.equal(w.history.length,1)
    assert.equal(w.items[2].site.length,2)
  }
})
test('material replacements aggregate with the base quantity and use the work rate',()=>{
  const w=example()
  w.items[0].site=[['2','','','','']]
  w.items[0].recipe=[{code:'0367',factor:'-0.12'}]
  w.materials[0].rate='10'
  assert.equal(valuation(w).materials.find(m=>m.code==='0367').amount,'2.93')
  w.items[0].recipe[0].factor='-1'
  assert.throws(()=>complete(w),/negative/)
})
test('unknown amounts stay unavailable, confirmed zero is numeric',()=>{
  const w=example()
  w.items[2].semi=''
  w.materials[1].rate=''
  const v=valuation(w)
  assert.equal(v.labour,null)
  assert.equal(v.material,null)
  assert.equal(v.rows[0].semi,null)
  w.items[2].semi='0'
  w.materials[1].rate='0'
  assert.equal(valuation(w).rows[0].semi,'0.00')
  w.items[2].recipe=[]
  assert.equal(valuation(w).material,null)
})
test('SECURE table positions preserve division, missing dimensions and rounded factors',()=>{
  const page=[]
  const line=(y,...texts)=>texts.forEach((t,i)=>{if(t)page.push([36+i*60,y,t])})
  line(40,'1','79.03.01b','--','Work')
  line(66,'Sl No','Description','No','L','B','D','CF','Quantity','Remark')
  line(90,'1','Stage','2','6/2',null,'1',null,'6.0000')
  line(120,'LIST')
  line(150,'0367','Cement',null,'tonne','0.0043','50','0.22','0.4250')
  line(160,'0293','Stone',null,'cum','-0.5900','50','-29.50','-59.0000')
  line(170,'0115','Labour',null,'Day','1.0','30','30','100')
  line(190,'Total Quantity')
  line(200,'Say','100.000 cum','@ (cum) 105 /')
  const w=estimate([page]),a=w.items[0]
  assert.equal(a.estimate[0].verified,true)
  assert.deepEqual(a.estimate[0].values,['2','6/2','','1',''])
  assert.deepEqual(a.recipe.map(m=>m.factor),['0.00425','-0.5900'])
  assert.equal(a.rate,'105')
  assert.equal(remaining(w,a),null)
  assert.equal(w.materials[0].rate,'')
})
test('attachment refuses a different work or ambiguous repeated codes',()=>{
  const w=example(),ref=structuredClone(w)
  ref.code='OTHER'
  assert.throws(()=>mergeEstimate(w,ref),/differ/)
  ref.code=w.code
  ref.items=[ref.items[0],structuredClone(ref.items[0])]
  assert.throws(()=>mergeEstimate(w,ref),/matching/)
  ref.items.pop()
  ref.items[0].rate='800'
  assert.equal(mergeEstimate(w,ref),1)
  assert.equal(w.items[0].rate,'3.3696')
})
function source(){
  const voucher={work_code:'GP/1',source:'portal',code:'0367',payment_date:'04/01/2026',amount:'20',voucher:'V1'}
  return {work_code:'GP/1',work:{code:'GP/1',name:'GP - Village - Site',page_details:{
    measurement_date:'05/01/2026',activities:[{code:'A',unit:'cum',description:'Dig',values:{txt_unitcost:'120',txt_unskilledSoR:'30',txt_semiskilledSoR:'20',txt_skilledSoR:'5'}}]},
    portal_material_payments:[voucher,voucher,{...voucher,work_code:'GP/2'},{...voucher,payment_date:'10/01/2026'}],
    portal_labour_payments:[{muster_roll:'102',kind:'unskilled',paid_by_date:{'04/01/2026':'12','06/01/2026':'1'}}]},
    rows:[{code:'A',name:'Dig',sanction_quantity:'8',previous_quantity:'3',unit_price:'99'}],
    books:[{id:'12',work_code:'GP/1',muster_roll:'102',material_amount:'30',labaur_cost:'90',rows:[{code:'A',quantity:'3',total:'360',measurement_date:'03/01/2026'}]}]}
}
test('capture separates work, dates, opening quantity and dated payment evidence',()=>{
  const w=checkWork(capture(source()))
  assert.equal(w.gram,'Village')
  assert.equal(w.gp,'GP')
  assert.equal(w.items[0].rate,'120')
  assert.equal(remaining(w,w.items[0]).toString(),'5')
  assert.equal(bill(w,'2026-01-03').paid,null)
  const b=bill(w,'2026-01-05')
  assert.equal(b.payments.length,2)
  assert.equal(b.paid,'20.00')
  assert.equal(b.due,'10.00')
  const data=source()
  data.books[0].work_code='OTHER'
  assert.throws(()=>capture(data))
})
test('Windows draft matches activity identity, capture and site quantity',async()=>{
  const data={version:1,work_code:'GP/1',capture:source(),rows:[['1: A','Dig',8,120,55]],entries:[['1: A','Dig',2,120,55]],site_measurements:{'1: A':[['1','2','','','']]},site_page_number:'3'}
  const read=()=>readWork(new File([JSON.stringify(data)],'draft.json'))
  const w=await read()
  assert.equal(w.stage.page,'3')
  assert.equal(valuation(w).amount,'240.00')
  data.site_measurements['1: A'][0][1]='5'
  await assert.rejects(read,/quantity/)
})
test('invalid history dates, missing activity references and unsafe totals are rejected',()=>{
  assert.equal(fmtDate('2025-02-29'),'—')
  for(const change of [h=>h.date='<img>',h=>h.rows[0].id='lost',h=>h.amount='1e100000000',h=>h.rows[0].site[0][0]='20']){
    const w=example()
    change(w.history[0])
    assert.throws(()=>checkWork(w))
  }
})
test('HTML and Word exports escape untrusted labels and preserve historical names',()=>{
  const w=example()
  w.name='<img src=x> & Example'
  complete(w)
  w.name='Revised'
  for(const type of ['note','engineer','bill','history']){
    const doc=report(w,type,type==='history'?null:w.history[1])
    const html=preview(doc)
    assert.doesNotMatch(html,/<img/)
    const xml=strFromU8(unzipSync(word(doc))['word/document.xml'])
    assert.match(xml,/<w:tbl>/)
    if(type!=='history')assert.match(xml,/&lt;img src=x&gt; &amp; Example/)
  }
})
