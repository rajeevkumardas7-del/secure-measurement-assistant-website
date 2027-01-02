import {zipSync,strToU8} from './vendor/fflate.mjs'
import {download,esc} from './reports.mjs'
import {blank,check} from './valuation.mjs'

const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg='http://schemas.openxmlformats.org/package/2006/relationships'
const xml=body=>strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+body)
const col=i=>(i>=26?col(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26)
const numeric=(t,i,v)=>t.numbers.includes(i)&&/^-?(?:\d+(\.\d*)?|\.\d+)$/.test(v)
const width=(t,i)=>i===1?46:i===0?18:t.numbers.includes(i)?17:t.cols[i]==='Unit'?10:24
const identity=w=>[w.name,w.code,w.gram,w.gp,w.block].filter(Boolean).join('   /   ')
const value=(v,n)=>blank(v)&&n?'—':String(v??'')
function styles(){
  const colors=['FFFFFFFF','FF142845','FF056B60']
  const border=['left','right','top','bottom'].map(edge=>'<'+edge+' style="thin"><color rgb="FFD1DDEA"/></'+edge+'>').join('')
  const formats=[[1,0,0],[0,2,0],[0,3,0],[1,0,1],[1,0,1,1],[1,0,1,2],[2,4,1],[2,4,1,2],[1,0,0]]
  return xml('<styleSheet xmlns="'+main+'"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00##########"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>'+
    '<fonts count="3">'+colors.map((c,i)=>'<font>'+(i===1?'':'<b/>')+'<sz val="11"/><color rgb="'+c+'"/><name val="Calibri"/></font>').join('')+'</fonts>'+
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+['FF132C50','FF125E77','FFE4F6F0'].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills>'+
    '<borders count="2"><border/><border>'+border+'</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="'+formats.length+'">'+formats.map(([font,fill,b,num],i)=>'<xf xfId="0" fontId="'+font+'" fillId="'+fill+'" borderId="'+b+'" numFmtId="'+(num?163+num:0)+'" applyNumberFormat="1" applyAlignment="1" applyFill="1" applyBorder="1" applyFont="1"><alignment horizontal="'+(i===8?'left':'center')+'" vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
}
export function workbook(w,t){
  const {cols,rows,groups=[],numbers,summary=[]}=t
  check(cols.length<=16384,'Too many dates for an Excel sheet. Download PDF instead.')
  const merges=[],sheet=[]
  function line(values,ht,style,isTotal=false){
    const n=sheet.length+1
    const cells=values.map((v,i)=>{
      const asNumber=!style&&numeric(t,i,v)
      const money=/₹/.test(cols[i])&&!/rate/i.test(cols[i])
      const id=style||(isTotal?(asNumber?7:6):asNumber?(money?5:4):i===1?8:3)
      const cell='<c r="'+col(i)+n+'" s="'+id+'"'
      // Keep codes, expressions and untrusted labels as text. Never emit formulas.
      return asNumber?cell+' t="n"><v>'+v+'</v></c>':cell+' t="inlineStr"><is><t xml:space="preserve">'+esc(value(v,!style&&numbers.includes(i)&&(!isTotal||v!=='')&&!['No.','L','B','D','CF'].includes(cols[i])))+'</t></is></c>'
    }).join('')
    sheet.push('<row r="'+n+'" ht="'+ht+'" customHeight="1">'+cells+'</row>')
  }
  function heading(text,style,height){
    line([text],height,style)
    merges.push('A'+sheet.length+':'+col(cols.length-1)+sheet.length)
  }
  heading('SECURE    /    '+t.title,1,31)
  heading(identity(w),8,40)
  if(t.note)heading(t.note,8,44)
  if(groups.length){
    const n=sheet.length+1
    const group=['Item details']
    groups.forEach((g,i)=>{
      const j=3+i*9
      group[j]=g
      merges.push(col(j)+n+':'+col(j+8)+n)
    })
    merges.push('A'+n+':C'+n)
    line(group,35,2)
  }
  line(cols,36,1)
  const top=sheet.length
  for(const row of rows){
    const longest=Math.max(1,...row.map((v,i)=>Math.ceil(String(v??'').length/(width(t,i)*0.82))))
    line(row,Math.min(409,Math.max(30,longest*16+10)))
  }
  for(const row of summary)line(row,31,0,true)
  const data='<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="'+top+'" topLeftCell="C'+(top+1)+'" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>'+
    '<cols>'+cols.map((_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width(t,i)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+sheet.join('')+'</sheetData>'+
    '<mergeCells count="'+merges.length+'">'+merges.map(address=>'<mergeCell ref="'+address+'"/>').join('')+'</mergeCells><pageSetup orientation="landscape"/></worksheet>'
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.'
  return zipSync({
    '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'styles+xml"/></Types>'),
    '_rels/.rels':xml('<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml':xml('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Valuation" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':xml('<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'),
    'xl/styles.xml':styles(),'xl/worksheets/sheet1.xml':xml(data)
  })
}

let loaded
async function loadFonts(){
  const files=['Noto-400Regular.ttf','Noto-700Bold.ttf']
  const script=new Promise((resolve,reject)=>{
    if(globalThis.pdfMake)return resolve()
    const tag=document.createElement('script')
    tag.src=new URL('./vendor/pdfmake.min.js',import.meta.url)
    tag.onload=resolve
    tag.onerror=()=>reject(Error('Could not open the PDF writer. Please try again.'))
    document.head.append(tag)
  })
  const vfs={}
  await Promise.all([script,...files.map(async file=>{
    const response=await fetch(new URL('./vendor/'+file,import.meta.url))
    check(response.ok,'Could not load the PDF fonts. Please try again.')
    const a=new Uint8Array(await response.arrayBuffer())
    let text=''
    for(let i=0;i<a.length;i+=8192)text+=String.fromCharCode(...a.subarray(i,i+8192))
    vfs[file]=btoa(text)
  })])
  return [{Noto:{normal:files[0],bold:files[1],italics:files[0],bolditalics:files[1]}},vfs]
}
export function documentFor(w,t){
  const grouped=t.groups?.length,wide=t.cols.length>8
  const content=[]
  for(let g=0;g<(grouped||1);g++){
    const cut=row=>grouped?[...row.slice(0,3),...row.slice(3+9*g,12+9*g)]:row
    const cols=cut(t.cols)
    const widths=cols.map((c,i)=>i===1?'*':i===0?75:c==='Unit'?38:/^(No\.|L|B|D|CF)$/.test(c)?46:t.numbers.includes(i)?(wide?77:92):c.startsWith('Material code')?235:84)
    const line=(values,kind)=>cut(values).map((v,i)=>({
      text:value(v,kind!=='title'&&t.numbers.includes(i)&&!(kind==='sum'&&v==='')&&!['No.','L','B','D','CF'].includes(cols[i])),
      bold:!!kind,alignment:i===1?'left':'center',color:kind==='title'?'white':kind?'#06534e':'#132c50',fillColor:kind==='title'?'#152f52':kind?'#dcf4ef':undefined
    }))
    const body=[line(t.cols,'title'),...t.rows.map(r=>line(r)),...(t.summary||[]).map(r=>line(r,'sum'))]
    if(grouped)body.unshift([{text:t.groups[g],colSpan:cols.length,alignment:'center',bold:true,fillColor:'#115776',color:'#ffffff'},...Array(cols.length-1).fill({})])
    content.push({text:t.title,fontSize:18,bold:true,pageBreak:g?'before':undefined},
      {text:identity(w),fontSize:10,bold:true,margin:[0,4,0,6]},
      {text:t.note||'',fontSize:9,color:'#415b74',margin:[0,0,0,12]},
      {table:{widths,body,headerRows:grouped?2:1},layout:{hLineColor:()=>'#bed0df',vLineColor:()=>'#bed0df',hLineWidth:()=>0.5,vLineWidth:()=>0.5,
        paddingTop:()=>5,paddingBottom:()=>5,fillColor:i=>i%2?null:'#f2f6fb'}})
  }
  return {pageSize:wide?'A3':'A4',pageOrientation:'landscape',pageMargins:[30,40,30,40],
    info:{title:t.title,author:'SECURE Valuation'},defaultStyle:{font:'Noto',fontSize:wide?9:10,color:'#132c50'},
    header:{text:'SECURE    /    VALUATION                                 '+w.code,margin:[30,15],bold:true,fontSize:9,color:'#056b60'},
    footer:(page,pages)=>({text:t.title+'    /    '+page+' of '+pages,alignment:'right',margin:[30,10],fontSize:9}),content}
}
export async function exportTable(format,w,t){
  check(t.rows.length||t.summary?.length,'There are no rows to download.')
  const name=t.title+' '+w.code
  if(format==='xlsx'){
    download(new Blob([workbook(w,t)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name+'.xlsx')
  }else{
    loaded??=loadFonts().catch(e=>{loaded=null;throw e})
    const [fonts,vfs]=await loaded
    const pdf=globalThis.pdfMake.createPdf(documentFor(w,t),{},fonts,vfs)
    const blob=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('PDF preparation timed out. Try Excel or a smaller report.')),90000)
      pdf.getBlob(b=>{clearTimeout(timer);resolve(b)})
    })
    download(blob,name+'.pdf')
  }
}
