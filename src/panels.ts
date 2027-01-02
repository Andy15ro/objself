import type {State} from './model.ts'
import {active,getItem,timeLabel} from './model.ts'
import {formatDay,yearOf,sequence,shift,weekdays} from './dates.ts'
import {button,ib,option,icon,idAttr,heading,escape as e} from './ui.ts'
import {clockAt,planDay,nowMinute} from './planner.ts'
import {time,goals,historyRows,percent} from './stats.ts'
import {balance,dna,wrapped,weekCount,weekIndex} from './features.ts'
import type {parseQuick} from './features.ts'
import {widgets,scenes} from './personal.ts'

const b=(act:string,label:string,id='',glyph='',cls='outline small')=>button('x-'+act,label,glyph,idAttr(id),cls)
const tiny=(act:string,title:string,glyph:string,id='')=>ib('x-'+act,title,glyph,idAttr(id))
const actions=(html:string)=>`<div class="st-actions">${html}</div>`
const tag=(text:string)=>`<span class="eyebrow">${text}</span>`
const card=(title:string,body:string,side='',cls='')=>`<section class="card st-card x-card ${cls}"><header><h2>${title}</h2>${side}</header>${body}</section>`
const meter=(n:number)=>`<div class="st-meter"><i style="width:${Math.min(100,n)}%"></i></div>`
const row=(text:string,side:string)=>`<div class="st-row"><div>${text}</div>${side}</div>`
const moneyText=(s:State,n:number)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:s.studio.money.currency}).format(n/100)
const tabs={live:'Live Day',tree:'Growth tree',dna:'Personal DNA',vision:'Vision Board',weeks:'Life calendar',wrapped:'Wrapped',money:'Finance'}
export type Panel=keyof typeof tabs
export type Selection={tab:Panel,year:number,month:string,annual:boolean,slide:number}
const titleFor=(s:State,id:string)=>id?`<p>${e(getItem(s,id)?.title||'')} · ${getItem(s,id)?.year}</p>`:''
const edit=(type:string,id:string)=>actions(tiny(type,'Edit','pen',id)+tiny('delete-'+type,'Delete','trash',id))
const nav=(tab:Panel)=>b('tab','Open',tab,'arrow','plain small')
const mins=(v:number)=>time(60000*v)
export function liveDay(s:State,d:string,at=nowMinute()){
  const {timeline,missing,deferred}=planDay(s,d)
  const open=timeline.filter(r=>!r.done)
  const current=open.filter(r=>r.start<=at&&r.end>at)
  const next=open.find(r=>r.start>at)
  const task=current[0]||next||open.filter(r=>r.task).at(-1)
  const timer=s.extras.timer
  let end=at,busy=0
  for(const r of open){
    busy+=Math.max(0,r.end-Math.max(r.start,end))
    end=Math.max(end,r.end)
  }
  const clock=`<svg class="x-dial" viewBox="-116 -116 232 232" role="img" aria-label="24 hour timeline, ${clockAt(at)}">
    <g fill="none" stroke-width="15" transform="rotate(-90)"><circle r="84" stroke="var(--line)"/>
      ${timeline.map(r=>`<circle r="84" pathLength="1440" stroke="${r.color}" opacity="${r.done?.4:1}" stroke-dasharray="${r.minutes} ${1440-r.minutes}" stroke-dashoffset="-${r.start}"><title>${clockAt(r.start)} – ${clockAt(r.end)} · ${e(r.title)}</title></circle>`).join('')}</g>
    ${sequence(24).map(n=>`<path transform="rotate(${15*n})" d="M0 -71V-${n%3?68:64}" stroke="var(--muted)"/>`).join('')}
    <g fill="currentColor" text-anchor="middle" font-size="10"><text y="-99">00</text><text x="105" y="4">06</text><text y="107">12</text><text x="-105" y="4">18</text>
      <text y="3" font-size="27" font-weight="650">${clockAt(at)}</text><text y="20" fill="var(--muted)">${mins(1440-at-busy)} free</text></g>
    <g transform="rotate(${at/4})"><path d="M0 -49V-97" stroke="currentColor" stroke-width="2.5"/><circle cy="-84" r="5" stroke="var(--surface)" stroke-width="2" fill="currentColor"/></g></svg>`
  const controls=task?actions((!timer?b('start','Start',task.key,'play','primary'):timer.key===task.key?'':button('nav','Timer','clock','data-page="focus"','outline small'))+
    (task.task||timer?.key===task.key?b('done','Finish',task.key,'check'):'')+
    (!task.fixed?b('later','+15 min',task.key):'')+(timer?.key!==task.key?b('skip','Skip',task.key,'','plain small'):'')):''
  return `<div class="x-live">${clock}<div>${tag(current.length?'Now':next?'Up next':task?'Still open':'Your day')}
    <h2>${task?e(task.title):'Free time'}</h2>
    <p>${task?clockAt(task.start)+' – '+clockAt(task.end)+(current.length?' · '+mins(task.end-at)+' left':next?' · in '+mins(next.start-at):''):'Your next block will appear here.'}</p>
    ${controls}${current.slice(1).map(r=>'<p>Also now · '+e(r.title)+'</p>').join('')}
    ${current.length&&next?'<p>Next · '+clockAt(next.start)+' · '+e(next.title)+'</p>':''}
    ${missing.length||deferred.length?'<p>'+missing.length+' outside planning window · '+deferred.length+' set aside</p>':''}
    ${s.studio.energy.some(r=>r.date===d&&r.apply&&r.level===5)?'<p>High energy · Try an extra '+s.studio.flow.work+' min Focus session in a free window.</p>':''}
    </div></div>`
}
export function liveWidget(s:State,d:string,full=false){
  const level=s.studio.energy.find(r=>r.date===d)
  const link=full?button('nav','Smart Day','spark','data-page="smart"','plain small'):nav('live')
  const rows=full?planDay(s,d).timeline.map(r=>row(`<b style="border-left:4px solid ${r.color};padding-left:10px">${clockAt(r.start)} – ${clockAt(r.end)}</b> · ${e(r.title)}`,r.done?'Done':tiny('start','Start focus','play',r.key))).join(''):''
  return card('Live Day',`<div data-live="${nowMinute()}">${liveDay(s,d)}</div>${rows}`,actions(b('pilot','Autopilot','','spark','plain small')+b('energy',level?'Energy '+level.level+'/5':'Energy','','sun','plain small')+link))
}
export function treeWidget(s:State,d:string,y=yearOf(d),full=false){
  const rows=historyRows(s,d)
  const targets=goals(s,y,rows).filter(g=>g.i.kind==='goal')
  const branches=targets.map(({i,rate,label},n)=>{
    const ids=new Set([i.id,...s.items.filter(a=>a.parent===i.id).map(a=>a.id)])
    const done=rows.filter(r=>r.done&&ids.has(r.item))
    const days=new Set(done.map(v=>v.date)).size
    const side=n%2?1:-1,y=244-Math.floor(n/2)*49-(n%2)*14
    const leaves=Math.min(9,done.length)
    return {i,rate,label,days,art:`<g transform="translate(200 ${y}) scale(${side} 1)">
      <title>${e(i.title)} · ${done.length} completions</title>
      <path d="M0 0 Q58 -2 121 -57 M69 -22 Q83 -40 85 -56" fill="none" stroke="#b1865e" stroke-width="5" stroke-linecap="round"/>
      ${sequence(leaves).map(k=>`<ellipse rx="7" ry="14" fill="${['#42a375','#84c980','#299981'][k%3]}" transform="translate(${30+k*11} ${-k*5-(k%2?14:0)}) rotate(${k%2?25:68})"/>`).join('')}
      ${days>=5?sequence(5).map(k=>`<ellipse cx="0" cy="-7" rx="4" ry="6" fill="#ec8db3" transform="translate(86 -57) rotate(${k*72})"/>`).join(''):''}
      ${rate>=100?'<circle cx="123" cy="-48" r="10" fill="#f3a448"/>':''}</g>
      <text x="${200+side*154}" y="${y-47}" text-anchor="middle" fill="currentColor" font-size="14">${n+1}</text>`}
  })
  const art=`<svg viewBox="0 0 400 300" class="x-tree" role="img" aria-label="Growth across ${branches.length} goals">
    <ellipse cx="200" cy="279" rx="110" ry="8" fill="var(--light)"/>
    <path d="M164 280Q193 268 195 225L200 24L207 225Q211 269 237 280Z" fill="#9e7551"/>
    <ellipse cx="208" cy="25" rx="7" ry="15" fill="#64b588" transform="rotate(38 208 25)"/>
    ${branches.map(g=>g.art).join('')}</svg>`
  return card('Growth tree',art+(branches.length?branches.map(({i,rate,label},n)=>`<button class="st-goal" data-act="metric" ${idAttr(i.id)}><span>${n+1} · ${e(i.title)} <small>${e(label)}</small></span><b>${rate}%</b>${meter(rate)}</button>`).join(''):'<p>Plant your first branch with a goal in Year plan.</p>')+
    '<p>Leaves grow with completions. Five active days bring a flower. Reaching 100% adds fruit.</p>',full?actions(tiny('year','Previous year','left','-1')+y+tiny('year','Next year','right','1')):nav('tree'))
}
function visionCard(s:State,v:State['studio']['vision'][number],full:boolean){
  return `<article class="x-vision">${v.image?`<img src="${v.image}" alt="">`:''}${tag(v.years+' year'+(v.years===1?'':'s'))}<h2>${e(v.title)}</h2><p class="st-text">${e(v.detail)}</p>${titleFor(s,v.item)}${full?edit('vision',v.id):''}</article>`
}
export function visionWidget(s:State,full=false){
  const items=s.studio.vision.slice().sort((a,b)=>a.years-b.years)
  return card('Vision Board',items.length?`<div class="x-tiles">${(full?items:items.slice(0,1)).map(v=>visionCard(s,v,full)).join('')}</div>`:'<p>Save a destination, a quote or a goal for your future self.</p>',full?b('vision','Add vision','','plus'):nav('vision'))
}
const periodControl=(v:Selection)=>actions(tiny('period','Previous','left','-1')+(v.annual&&v.tab==='wrapped'?v.month.slice(0,4):formatDay(v.month+'-01','month'))+tiny('period','Next','right','1'))
export function finance(s:State,month:string,v?:Selection){
  const m=s.studio.money,{rows,budget,income,expenses}=balance(s,month),cash=(n:number)=>moneyText(s,n)
  const total=card('Balance · '+month,`<h1>${cash(income-expenses)}</h1><p>Income ${cash(income)} · Spent ${cash(expenses)}</p>
    ${budget?meter(percent(expenses,budget))+'<p>'+cash(budget-expenses)+' remaining of '+cash(budget)+'</p>':'<p>No budget set for this month.</p>'}`,v?periodControl(v):nav('money'))
  if(!v)return total
  return total+actions(b('cash','Add transaction','','plus','primary')+b('budget','Monthly budget','','gear')+b('saving','Savings goal','','plus'))+
    card('Transactions',rows.map(r=>row(`<b>${e(r.category)}</b><p>${formatDay(r.date,'brief')} · ${r.kind==='income'?'+':'−'}${cash(r.amount)}</p>`,edit('cash',r.id))).join('')||'<p>Add income and expenses manually.</p>')+
    card('Savings',m.savings.map(r=>row(`<b>${e(r.title)}</b>${titleFor(s,r.item)}<p>${cash(r.current)} of ${cash(r.target)}</p>${meter(percent(r.current,r.target))}`,edit('saving',r.id))).join('')||'<p>Savings are tracked separately from transactions.</p>')
}

function lifeCalendar(s:State,d:string){
  const {birth,years,events}=s.studio
  if(!birth)return card('Life calendar','<p>Set your date of birth and a time horizon to see one square per week.</p>',b('birth','Set dates','','gear'))
  const n=weekCount(birth,years),now=weekIndex(birth,d)
  const notes=new Map(events.map(r=>[weekIndex(birth,r.date),r.text]))
  // One keyboard stop per row group is unnecessary. The date form offers direct access to every week.
  const grid=sequence(n).map(k=>`<button data-act="x-week" data-id="${k}" tabindex="${k===Math.min(n-1,now)?0:-1}" class="${k<now?'past':k===now?'current':''} ${notes.has(k)?'marked':''}" title="Week ${k+1} · ${shift(birth,k*7)}${notes.has(k)?' · '+e(notes.get(k)!):''}"></button>`).join('')
  return card('Life calendar',`<p>${Math.min(now+1,n).toLocaleString()} of ${n.toLocaleString()} weeks · ${years} years. Select a week to add a memory or milestone. Gold marks a week with an event.</p>
    <div class="x-weeks">${grid}</div>`,b('birth','Set dates','','gear'))+
    card('Moments',events.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(r=>row(`<b>${formatDay(r.date,'brief')}</b><p class="st-text">${e(r.text)}</p>`,edit('event',r.id))).join('')||'<p>Add a trip, a birthday or something worth remembering.</p>',b('event','Add moment','','plus'))
}
function story(s:State,d:string,v:Selection){
  const period=v.annual?v.month.slice(0,4):v.month,pages=wrapped(s,d,period)
  const [title,detail]=pages[v.slide]
  return actions(b('annual',v.annual?'View month':'View year')+periodControl(v))+`<section class="x-story">
    <div class="x-steps">${pages.map((_,n)=>`<button aria-label="Slide ${n+1}" data-act="x-slide" data-id="${n}" aria-pressed="${n===v.slide}"></button>`).join('')}</div>
    ${tag('Objself · '+period+' · '+(v.slide+1)+' / '+pages.length)}
    <div><h1>${e(title)}</h1><p class="st-text">${e(detail)}</p></div>
    ${actions(b('slide','Previous',String((v.slide+pages.length-1)%pages.length),'left')+b('slide',v.slide===pages.length-1?'Replay':'Continue',String((v.slide+1)%pages.length),'right'))}
  </section>`
}
export function explore(s:State,d:string,v:Selection){
  const panels:Record<Panel,()=>string>={
    live:()=>liveWidget(s,d,true),tree:()=>treeWidget(s,d,v.year,true),vision:()=>visionWidget(s,true),weeks:()=>lifeCalendar(s,d),
    money:()=>finance(s,v.month,v),wrapped:()=>story(s,d,v),
    dna:()=>card('Personal DNA','<p>Patterns from your own records. Averages describe associations, not causes.</p><div class="x-tiles">'+
      dna(s,d).map(([label,detail])=>`<article><b>${label}</b><p>${e(detail)}</p></article>`).join('')+'</div>',
      button('z-sleep','Sleep activity','moon','','outline small'))
  }
  return `<header class="page-head st-head"><h1>Explore</h1>${b('quick','Quick Add','','plus','primary')}</header><div class="st-stack">
    <div class="z-tabs x-tabs">${Object.entries(tabs).map(([key,title])=>button('x-tab',title,'',idAttr(key)+` aria-pressed="${key===v.tab}"`)).join('')}${button('z-tab','Trophies','star',idAttr('4'))}</div>
    ${panels[v.tab]()}</div>`
}
export function customize(s:State){
  const {minimal,glass}=s.studio.dashboard
  return heading('Your dashboard')+actions(b('minimal',minimal?'Full dashboard':'Minimal Mode','','layout')+
    button('x-glass','Liquid Glass · '+(glass?'On':'Off'),'spark',`aria-pressed="${glass}"`,'outline small'))+
    '<p>Drag rows or use the arrows. Half width fits two cards on larger screens.</p>'+s.studio.widgets.map(({key,wide,visible},i)=>
    `<div class="x-widget" data-widget="${key}" draggable="true"><b>${widgets[key]}</b>${actions(
      b('visible',visible?'Hide':'Show',key)+b('wide',wide?'Full width':'Half width',key)+
      (i?tiny('up','Move up','up',key):'')+(i<s.studio.widgets.length-1?tiny('down','Move down','down',key):''))}</div>`).join('')+
    actions(b('reset','Reset layout')+button('close','Done','check','','primary'))
}
export const historyButtons=()=>actions(b('undo','Undo','','undo')+b('redo','Redo','','redo')+b('layout','Dashboard','','layout'))
export const focusOptions=(s:State)=>actions(b('flow',s.studio.flow.cycles?`${s.studio.flow.work} / ${s.studio.flow.rest} min`:'Timer settings','','gear')+
  button('x-audio','Ambient sound','', 'aria-pressed="false"','outline small'))
const input=(name:string,label:string,value:string|number='',type='text',attrs='')=>
  `<label>${label}<input required type="${type}" name="${name}" value="${e(String(value))}" ${attrs}></label>`
const text=(name:string,label:string,value='',max=120)=>input(name,label,value,'text',`maxlength="${max}"`)
const decimal=(name:string,label:string,value?:number)=>input(name,label,value===undefined?'':value,'text','inputmode="decimal"')
const pick=(name:string,label:string,values:(string|number)[],current:string|number)=>`<label>${label}<select name="${name}">${values.map(v=>option(String(v),String(v),v===current)).join('')}</select></label>`
const link=(s:State,id='')=>`<label>Year plan<select name="item">${option('','Independent',!id)}${s.items.filter(i=>i.kind==='goal'&&(!i.archived||i.id===id)).map(i=>option(i.id,i.year+' · '+i.title,i.id===id)).join('')}</select></label>`
const check=(name:string,label:string,on:boolean)=>`<label class="row"><input type="checkbox" name="${name}" ${on?'checked':''}>${label}</label>`
export function form(type:string,title:string,html:string,save='Save',id=''){
  return heading(title)+`<form class="stack st-form" data-desk="${type}" ${idAttr(id)}>${html}<p class="form-error" role="alert"></p><button class="btn primary" type="submit">${save}</button></form>`
}
export function proposal(s:State,p:ReturnType<typeof parseQuick>){
  const goals=active(s,yearOf(p.date)).filter(i=>i.kind==='goal')
  return form('confirm','Check your activity',`<div class="hint"><b>${e(p.title)}</b><p>${formatDay(p.date)} · ${timeLabel(p.timing)}</p>
    ${p.repeat?'<p>'+p.days.map(k=>weekdays[k]).join(', ')+' through '+p.end+'</p>':''}</div>
    <label>Save as an action under<select name="item">${goals.map(i=>option(i.id,i.title,i.title==='Quick Add')).join('')}
    ${option('','Create a Quick Add goal',!goals.length)}</select></label>${b('quick','Edit request')}`,'Add to plan')
}
export function deskForm(s:State,d:string,type:string,id:string,v:Selection,request:string){
  const {wake,money,flow,energy,vision,events,birth,years}=s.studio
  const date=(val=d)=>input('date','Date',val,'date')
  switch(type){
    case 'quick':return form(type,'Quick Add',input('request','What do you want to do?',request,'text','maxlength="220" placeholder="Mâine la 17:00 sală 90 min"')+
      '<p>Try “În fiecare luni, miercuri și vineri citesc 30 min” or “Zilnic plimbare 1 oră”. Defaults to today and your Smart Day duration.</p>','Preview')
    case 'energy':{
      const pick=energy.find(r=>r.date===d)
      return form(type,'Morning energy',`<p>How much energy do you have today?</p>
        <div class="x-energy">${['Starred essentials only','Light first, set aside demanding tasks','Normal order','Demanding first','Demanding first + extra focus suggestion'].map((t,i)=>
          `<label><input type="radio" name="level" value="${i+1}" ${(pick?.level||3)===i+1?'checked':''}><b>${i+1}</b> ${t}</label>`).join('')}</div>
        ${check('apply','Apply to flexible activities in Smart Day and Live Day',pick?.apply??false)}<p>Fixed hours and the Today checklist stay unchanged.</p>`)
    }
    case 'wake':return form(type,'Early Bird',date()+input('time','Wake target',clockAt(wake.time),'time')+input('minute','I woke up at',clockAt(wake.dates.find(r=>r.date===d)?.minute??nowMinute()),'time')+'<p>The target applies to all logged mornings.</p>')
    case 'flow':return form(type,'Focus settings',check('cycles','Automatic Pomodoro breaks',flow.cycles)+decimal('work','Work · 1–180 minutes',flow.work)+decimal('rest','Break · 1–60 minutes',flow.rest)+pick('scene','Scene',scenes,flow.scene)+'<p>Work and break lengths apply to new sessions. Breaks are excluded from logged work. Ambient sound is optional.</p>')
    case 'birth':return form(type,'Life calendar',input('birth','Date of birth',birth,'date',`max="${d}"`)+decimal('years','Years to display · 1–120',years))
    case 'event':case 'week':{
      const item=events.find(r=>r.id===id)
      return form('event','Life moment',date(type==='week'?shift(birth,Number(id)*7):item?.date||d)+`<label>Memory or milestone<textarea required maxlength="1200" name="text">${e(item?.text||'')}</textarea></label>`,'Save',item?.id)
    }
    case 'vision':{
      const item=vision.find(r=>r.id===id)
      return form(type,'Vision Board',text('title','Goal, place or quote',item?.title)+pick('years','Time horizon · years',[1,3,5,10],item?.years||1)+link(s,item?.item)+
        `<label>Details<textarea name="detail" maxlength="1200">${e(item?.detail||'')}</textarea></label><label>Photo · optional<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>`+
        (item?.image?check('clear','Remove photo',false):'')+'<p>A small copy is stored in your workspace and backups.</p>','Save',id)
    }
    case 'budget':return form(type,'Budget · '+v.month,decimal('budget','Monthly expenses limit · 0 to clear',balance(s,v.month).budget/100)+pick('currency','Display currency',['RON','EUR','USD','GBP','MDL','UAH'],money.currency)+'<p>Currency changes all labels without converting amounts.</p>')
    case 'saving':{
      const item=money.savings.find(r=>r.id===id)
      return form(type,'Savings goal',text('title','Name',item?.title)+decimal('target','Target',item?item.target/100:undefined)+decimal('current','Saved so far',(item?.current||0)/100)+link(s,item?.item),'Save',id)
    }
    case 'cash':{
      const item=money.transactions.find(r=>r.id===id)
      return form(type,'Transaction',pick('kind','Type',['expense','income'],item?.kind||'expense')+decimal('amount',money.currency,item?item.amount/100:undefined)+text('category','Category',item?.category,64)+date(item?.date||(d.startsWith(v.month)?d:v.month+'-01')),'Save',id)
    }
    default:throw Error('Unknown panel')
  }
}
