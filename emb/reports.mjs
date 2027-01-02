import {zipSync,strToU8} from './vendor/fflate.mjs'
import {D,dates,fmtDate,qty,money,bill,fields,rateNames,totalOf,measure,blank} from './valuation.mjs'
export const esc=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export function download(blob,name){
  const url=URL.createObjectURL(blob), link=document.createElement('a')
  link.href=url;link.download=name.replace(/[\\/:*?"<>|]/g,'-')
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
const table=(columns,rows)=>({columns,rows})
const project=(w,h)=>[w.name+'  ·  '+w.code,[w.gram,w.gp,w.block].filter(Boolean).join('   /   '),
  table(['Valuation date','Book no.','Page','Muster roll','Measurement period'],[[fmtDate(h.date),h.mb,h.page,h.roll,fmtDate(h.from)+' – '+fmtDate(h.to)]])]
const matHeader=['Material code','Material','Unit','Quantity','Rate ₹','Amount ₹']
const matRows=list=>list.map(m=>[m.code,m.name,m.unit,qty(m.q),m.rate||'—',money(m.amount)])
const amounts=rows=>table(['Item code','Activity','Unit','Qty','Amount ₹',...rateNames.map(t=>t+' ₹')],rows.map(r=>[r.code,r.name,r.unit,qty(r.q),money(r.amount),money(r.un),money(r.semi),money(r.skill)]))
const paid=['paid','semiPaid','skillPaid','materialPaid']
const names=['Unskilled','Semi-skilled','Skilled','Materials']
export const titles={note:'Valuation note sheet',engineer:'Engineer valuation sheet',bill:'Bill of work',history:'Previous valuation summary'}
export function report(w,kind,h){
  if(h?.work)w={...w,...h.work}
  const blocks=kind==='history'?[w.name+'  ·  '+w.code]:project(w,h)
  if(kind==='history'){
    const {days,rows}=dates(w)
    for(let i=0;i<days.length;i+=2){
      blocks.push(table(['Item code','Activity',...days.slice(i,i+2).flatMap(d=>['Qty','Amount ₹','Labour ₹'].map(k=>fmtDate(d)+' '+k))],rows.map(r=>[...r.slice(0,2),...r.slice(2+3*i,2+3*(i+2))])))
    }
  }else if(kind==='note'){
    const rolls=[...new Set((h.roll||'').split(/[,;\s]+/).filter(Boolean))]
    const block=new Map([['bilaigarh','बिलाईगढ़'],['simga','सिमगा']]).get(w.block.trim().toLowerCase())||w.block
    blocks.push('मूल्यांकन टीप पत्र   ·   जनपद पंचायत '+block,
      table(['विवरण','जानकारी','विवरण','जानकारी'],[
        ['ग्राम पंचायत',w.gp,'ग्राम',w.gram],['प्रस्तुति दिनांक',fmtDate(h.present),'मूल्यांकन दिनांक',fmtDate(h.date)],
        ['मस्टर रोल प्रारंभ',rolls[0],'मस्टर रोल अंतिम',rolls.at(-1)],['कुल मस्टर रोल',rolls.length||'','मानव दिवस',h.days],
        ['दैनिक मजदूरी ₹',h.wage,'मस्टर रोल राशि ₹',money(h.paid)],['कुल मूल्यांकन ₹',money(h.amount),'श्रम राशि ₹',money(h.labour)],
        ['अर्धकुशल भुगतान ₹',money(h.semiPaid),'कुशल भुगतान ₹',money(h.skillPaid)],
        ['सामग्री राशि ₹',money(h.material),'सामग्री भुगतान ₹',money(h.materialPaid)],
        ['कार्य की प्रगति',h.progress,'तकनीकी सहायक',h.engineer]]),
      'टीप  '+(h.remarks||'___________________________________________'),
      'हस्ताक्षर  __________________________             स्वीकृति  __________________________')
  }else if(kind==='engineer'){
    blocks.push('Current valuation',amounts(h.rows), 'Gross ₹ '+money(h.amount)+'   ·   Labour ₹ '+money(h.labour)+'   ·   Materials listed ₹ '+money(h.material))
    for(const r of h.rows){
      if(!r.site)continue
      const lines=[]
      for(const e of r.estimate||[])lines.push(['Estimate '+e.description,...e.values,e.printed])
      for(const v of r.site)lines.push(['Site',...v,qty(measure(v)?.q)])
      lines.push(['Portal equivalent',...r.portal,qty(r.q)])
      blocks.push(r.code+'   '+r.name+'  ('+r.unit+')',table(['Source',...fields,'Quantity'],lines),
        'Unit rate ₹ '+r.rate+'   ·   Labour rates ₹ '+rateNames.map((t,i)=>t+' '+(r.rates[i]||'—')).join('  /  '))
    }
    if(h.materials.length)blocks.push('Material components',table(matHeader,matRows(h.materials)))
  }else if(kind==='bill'){
    const b=bill(w,h.date)
    const totals=new Map()
    const labels={material:'Material',unskilled:'Unskilled',skilled_semi_combined:'Semi-skilled + skilled'}
    for(const r of b.list.flatMap(h=>h.rows)){
      const g=totals.get(r.id)
      if(!g){totals.set(r.id,{...r});continue}
      for(const k of ['amount','un','semi','skill'])g[k]=totalOf([g,r],k)
      g.q=D(g.q).plus(r.q).toFixed()
    }
    const labour=[...totals.values()]
    blocks.push('Cumulative valuation through '+fmtDate(h.date)+'   ·   Gross ₹ '+money(b.gross),amounts(labour),
      'Muster rolls and payments recorded for each valuation',
      table(['Date','Muster roll','Period',...names.map(n=>n+' paid ₹')],b.list.map(r=>[fmtDate(r.date),r.roll,fmtDate(r.from)+' – '+fmtDate(r.to),...paid.map(k=>money(r[k]))])))
    if(b.materials.length)blocks.push('Cumulative materials',table(matHeader,matRows(b.materials)))
    if(b.payments.length)blocks.push('Dated payments in imported records',
      table(['Date','Component','Roll / material code','Period or voucher','Paid ₹'],b.payments.map(p=>[fmtDate(p.date),labels[p.kind],p.ref,p.period||p.voucher,money(p.amount)])),
      'Dated payments take priority for that component. Manually recorded payments above are shown separately and are not added again.')
    const earned=[totalOf(b.list,'un'),totalOf(labour,'semi'),totalOf(labour,'skill'),b.material]
    const payouts=paid.map(k=>totalOf(b.list,k))
    const byKind=k=>b.payments.filter(p=>p.kind===k)
    const combined=byKind('skilled_semi_combined')
    if(byKind('unskilled').length)payouts[0]=totalOf(byKind('unskilled'),'amount')
    payouts[3]=b.paid
    const lines=names.map((label,i)=>{
      const p=combined.length&&(i===1||i===2)?null:payouts[i],value=earned[i]
      return [label,money(value),money(p),blank(p)||blank(value)?'—':money(D(value).minus(p))]
    })
    if(combined.length){
      const p=totalOf(combined,'amount')
      const value=earned[1]==null||earned[2]==null?null:D(earned[1]).plus(earned[2])
      lines.push(['Semi-skilled + skilled',money(value),money(p),value?money(value.minus(p)):'—'])
    }
    blocks.push('Payment reconciliation',table(['Component','Valued ₹','Recorded paid ₹','Balance ₹'],lines))
    if(earned.every(n=>!blank(n))&&!blank(b.gross)){
      const difference=earned.reduce((n,c)=>n.minus(c),D(b.gross))
      if(difference.abs().gt('0.01'))blocks.push('Gross less listed components ₹ '+money(difference)+'. Check overheads, deductions and missing components.')
    }
    if(w.items.some(a=>blank(a.prev)||D(a.prev).gt(0)))blocks.push('Opening quantities without dated valuations are excluded. This bill is partial.')
    if(b.list.some(r=>r.warnings.length))blocks.push('Some records are incomplete. Verify the rates, payments and BOQ before using this bill.')
  }
  const additions=kind==='bill'?w.history.filter(r=>r.date<=h.date):h?[h]:[]
  const lumpRows=additions.flatMap(r=>(r.lumps||[]).map(l=>[fmtDate(r.date),l.description,({un:'Labour',mat:'Material',semi:'Semi-skilled',skill:'Skilled',overall:'Overall only'})[l.bill],money(l.amount)]))
  if(lumpRows.length)blocks.push('Lump sums included in the gross valuation',table(['Date','Description','Assigned to','Amount ₹'],lumpRows))
  if(h?.mode==='match')blocks.push('Matched previous work. These quantities have not been added to the sanction balance again.')
  if(h&&kind!=='bill')blocks.push(...h.warnings)
  blocks.push('Prepared in SECURE Valuation. A dash means unavailable. Verify against the signed work records before payment.')
  return {title:titles[kind],blocks}
}
export function preview(report){
  return '<h1>'+esc(report.title)+'</h1>'+report.blocks.map(b=>typeof b==='string'?'<p>'+esc(b)+'</p>':
    '<div class="scroll"><table><thead><tr>'+b.columns.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+b.rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>').join('')
}
export function word({title,blocks}){
  const para=(s,size=21,bold=false)=>'<w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:cs="Nirmala UI"/>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>'
  const body=para(title,34,true)+blocks.map(b=>{
    if(typeof b==='string')return para(b)
    const width=Math.floor(14500/b.columns.length)
    const borders=['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="9BB1C7"/>').join('')
    return '<w:tbl><w:tblPr><w:tblBorders>'+borders+'</w:tblBorders></w:tblPr><w:tblGrid>'+b.columns.map(()=>'<w:gridCol w:w="'+width+'"/>').join('')+'</w:tblGrid>'+
      [b.columns,...b.rows].map((row,i)=>'<w:tr><w:trPr>'+(i?'':'<w:tblHeader/>')+'</w:trPr>'+row.map(v=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/>'+(i?'':'<w:shd w:fill="DDEDF7"/>')+'</w:tcPr>'+para(v,18,!i)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl><w:p/>'
  }).join('')
  return zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="900" w:left="900" w:right="900" w:bottom="900"/></w:sectPr></w:body></w:document>')
  })
}
