import type {State} from './model.ts'
import {getItem,timeLabel} from './model.ts'
import {historyRows} from './stats.ts'
import {shift,pad,sequence,weekday} from './dates.ts'
import {planDay} from './planner.ts'
import {escape as e} from './ui.ts'
export function tables(s:State,today:string){
  return {
    Plan:[['Year','Type','Item','Parent','Time','Favorite','Notes','Target date','Current','Goal','Unit','Archived'],
    ...s.items.map(i=>{
      const m=s.extras.metrics.find(v=>v.item===i.id)
      return [i.year,i.kind,i.title,getItem(s,i.parent)?.title||'',timeLabel(i.timing),i.favorite?'Yes':'',i.notes,i.target,m?.current??'',m?.target??'',m?.unit||'',i.archived]
    })],
    Tasks:[['Day','Task','Status'],...historyRows(s,today).map(r=>[r.date,getItem(s,r.item).title,r.done?'Done':'Open']),
      ...s.skips.map(r=>[r.date,getItem(s,r.item).title,'Skipped'])],
    Journal:[['Date','Rating','Note','Energy','Focus','Mood','Accomplished','Improve','Learned','Grateful','Tomorrow'],
      ...Array.from(new Set([...s.journal,...s.extras.evenings].map(j=>j.date))).sort().map(date=>{
        const j=s.journal.find(v=>v.date===date),r=s.extras.evenings.find(v=>v.date===date)
        return [date,j?.score??'',j?.note||'',...r?.scores.map(n=>n||'')||['','',''],...r?.answers||[]]
      })],
    Time:[['Date','Activity','Minutes'],...s.extras.sessions.map(f=>[f.date,f.title,Math.round(f.ms/600)/100])],
    Schedule:[['From','Activity','Days (Mon=1)','Time','Color'],...s.plus.weeks.flatMap(w=>w.blocks.map(b=>[w.from,b.title,b.days.map(n=>n+1).join(', '),timeLabel(b.timing),b.color]))],
    Ideas:[['Date','Category','Idea'],...s.extras.ideas.map(v=>[v.date,v.category,v.text])],
    Habits:[['Habit','Since','Date','Reason'],...s.plus.habits.flatMap(h=>h.marks.length?h.marks.map(m=>[h.title,h.since,m.date,m.reason]):[[h.title,h.since,'','']])]
  }
}
type Rows=(string|number)[][]
export function csv(rows:Rows){
  const cell=(v:string|number)=>{
    let str=String(v)
    if(typeof v==='string'&&/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(str))str="'"+str
    return '"'+str.replaceAll('"','""')+'"'
  }
  return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')
}
const words=(...ns:number[])=>new Uint8Array(ns.flatMap(n=>[n&255,n>>>8&255]))
const long=(n:number)=>words(n,n>>>16)
const join=(...pieces:Uint8Array[])=>{
  const out=new Uint8Array(pieces.reduce((n,p)=>n+p.length,0))
  let offset=0
  for(const p of pieces){out.set(p,offset);offset+=p.length}
  return out
}
function zip(files:Record<string,string>){
  const text=new TextEncoder()
  const directory:Uint8Array[]=[],fileParts:Uint8Array[]=[]
  let position=0
  for(const [path,body] of Object.entries(files)){
    const name=text.encode(path),bytes=text.encode(body)
    let crc=-1
    for(const b of bytes){
      crc^=b
      for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    const header=join(words(20,0,0,0,33),long(~crc),long(bytes.length),long(bytes.length),words(name.length,0))
    const local=join(long(0x04034b50),header,name,bytes)
    fileParts.push(local)
    directory.push(join(long(0x02014b50),words(20),header,words(0,0,0,0,0),long(position),name))
    position+=local.length
  }
  const index=join(...directory)
  return join(...fileParts,index,long(0x06054b50),words(0,0,directory.length,directory.length),long(index.length),long(position),words(0))
}
export function workbook(data:Record<string,Rows>){
  const sheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const types='application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const link=(i:number,type:string,target:string)=>`<Relationship Id="rId${i}" Type="${rels}/${type}" Target="${target}"/>`
  const root=(v:string)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${v}</Relationships>`
  const files:Record<string,string>={'_rels/.rels':root(link(1,'officeDocument','xl/workbook.xml'))}
  let names='',relationships='',overrides=''
  for(const [k,[name,rows]] of Object.entries(data).entries()){
    const n=k+1,path='worksheets/sheet'+n+'.xml'
    names+=`<sheet name="${e(name)}" sheetId="${n}" r:id="rId${n}"/>`
    relationships+=link(n,'worksheet',path)
    overrides+=`<Override PartName="/xl/${path}" ContentType="${types}worksheet+xml"/>`
    files['xl/'+path]=`<worksheet xmlns="${sheet}"><cols><col min="1" max="14" width="22" customWidth="1"/></cols><sheetData>${rows.map((row,i)=>
      `<row r="${i+1}">${row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':
      '<c t="inlineStr"><is><t xml:space="preserve">'+e(v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,''))+'</t></is></c>').join('')}</row>`).join('')}</sheetData></worksheet>`
  }
  files['xl/workbook.xml']=`<workbook xmlns="${sheet}" xmlns:r="${rels}"><sheets>${names}</sheets></workbook>`
  files['xl/_rels/workbook.xml.rels']=root(relationships)
  files['[Content_Types].xml']=`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}sheet.main+xml"/>${overrides}</Types>`
  return zip(files)
}
export function printTable(title:string,rows:Rows){
  return `<h1>Objself · ${e(title)}</h1><table>${rows.map((row,i)=>'<tr>'+row.map(v=>i?'<td>'+e(String(v))+'</td>':'<th>'+e(String(v))+'</th>').join('')+'</tr>').join('')}</table>`
}
export function quiet(a:State['plus']['alerts'],minute:number){
  return a.quiet<=a.wake?minute>=a.quiet&&minute<a.wake:minute>=a.quiet||minute<a.wake
}
export function alertsFor(s:State,date:string,from?:number){
  const config=s.plus.alerts
  const rows:{at:number,title:string,id:string}[]=[]
  function add(at:number,title:string,id:string){
    if(at>=0&&!quiet(config,at))rows.push({at,title,id})
  }
  const {timeline,missing}=planDay(s,date,from)
  if(config.start)for(const r of timeline)if(!r.done)add(r.start,'Starting · '+r.title,r.key+'-'+r.start)
  if([...timeline,...missing].some(v=>v.task&&!v.done))add(config.unresolved,'Review unfinished activities','open')
  if(!s.extras.evenings.some(r=>r.date===date))add(config.review,'Time for your evening review','review')
  if(weekday(date)===6)add(config.week,'Your weekly review is ready','week')
  add(config.sleep,'Wind down for sleep','sleep')
  return rows
}
function icsValue(str:string){
  return str.replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&')
}
function fold(line:string){
  let bytes=0,out=''
  for(const c of line){
    const size=new TextEncoder().encode(c).length
    if(bytes+size>75){out+='\r\n ';bytes=1}
    bytes+=size;out+=c
  }
  return out
}
export function agendaFile(s:State,start:string){
  const stamp=new Date().toISOString().replace(/[-:]|\.\d{3}/g,'')
  const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Objself//Smart Day//EN','CALSCALE:GREGORIAN']
  for(const day of sequence(7)){
    const date=shift(start,day)
    const at=(m:number)=>shift(date,Math.floor(m/1440)).replaceAll('-','')+'T'+pad(Math.floor(m/60)%24)+pad(m%60)+'00'
    const event=(name:string,a:number,b:number,id:string,alarm:boolean)=>{
      rows.push('BEGIN:VEVENT','UID:'+date+'-'+id+'@objself','DTSTAMP:'+stamp,'DTSTART:'+at(a),'DTEND:'+at(b),'SUMMARY:'+icsValue(name))
      if(alarm)rows.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsValue(name),'TRIGGER:PT0S','END:VALARM')
      rows.push('END:VEVENT')
    }
    for(const r of planDay(s,date).timeline)if(!r.done)event(r.title,r.start,r.end,r.key+'-'+r.start,s.plus.alerts.start&&!quiet(s.plus.alerts,r.start))
    for(const alert of alertsFor(s,date))if(!alert.id.includes('/'))event(alert.title,alert.at,alert.at+5,alert.id,true)
  }
  return [...rows,'END:VCALENDAR',''].map(fold).join('\r\n')
}
