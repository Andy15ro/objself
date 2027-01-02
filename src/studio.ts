import {accents} from './personal.ts'
import {landscape,skyBadge} from './landscape.ts'
import {pilotHint,pulseWidget} from './pulse.ts'
import type {Widget} from './personal.ts'
import {liveWidget,treeWidget,visionWidget,finance,historyButtons,focusOptions} from './panels.ts'
import type {State} from './model.ts'
import {launch,personal,tool} from './views.ts'
import {checked,checklist,getItem,position,slots,routineTime} from './model.ts'
import {heading,option,button,ib,idAttr,icon,escape as e} from './ui.ts'
import {months,weekdays,formatDay,shift,weekday,yearOf,sequence} from './dates.ts'
import {pages,categories,pageIcons} from './extras.ts'
import type {Page} from './extras.ts'
import {clockText,elapsed,goals,historyRows,discipline,mean,scores,remaining,daysLeft,percent,monthStats,
  monday,weekReport,time,comparison,subject,keyFor} from './stats.ts'

const nav=(page:Page,title=pages[page],cls='outline')=>button('nav',title,pageIcons[page],`data-page="${page}"`,cls)
const row=(main:string,aside='')=>`<div class="st-row"><div>${main}</div>${aside}</div>`
const text=(value:string)=>`<span class="st-text">${e(value)}</span>`
const empty=(msg:string)=>`<p class="st-empty">${msg}</p>`
const meter=(n:number)=>`<div class="st-meter"><i style="width:${Math.min(n,100)}%"></i></div>`
const card=(title:string,body:string,side='',cls='')=>`<section class="card st-card ${cls}"><header><h2>${title}</h2>${side}</header>${body}</section>`
const head=(title:string,sub:string,controls='')=>`<header class="page-head st-head"><div><div class="eyebrow">${sub}</div><h1>${title}</h1></div>${controls}</header>`
const submit=(label:string)=>`<p class="form-error" role="alert"></p><button class="btn primary" type="submit">${label}</button>`
const metric=(label:string,value:string|number,sub:string)=>`<div class="st-stat"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`
const stats=(...blocks:string[])=>`<div class="st-stats">${blocks.join('')}</div>`
const start=(key:string,label:string)=>ib('focus-pick','Focus on '+label,'clock',idAttr(key),'st-watch')
export const allPages=(s:State)=>heading('All sections')+`<div class="st-pages">${s.extras.order.filter(k=>!s.plus.hidden.includes(k)).map(k=>nav(k)).join('')}</div>`

export function dashboard(s:State,d:string){
  const y=yearOf(d),rows=historyRows(s,d),record=discipline(rows,d)
  const list=checklist(s,d),open=list.filter(i=>!checked(s,i.id,d)),done=list.length-open.length
  const important=new Set(s.weekAct.filter(b=>b.days.includes(weekday(d))).map(b=>b.item))
  const priority=(i:State['items'][number])=>2*Number(!!i.favorite)+Number(important.has(i.id))
  const top=open.sort((a,b)=>priority(b)-priority(a)).slice(0,3),rate=percent(done,list.length),reviews=s.extras.evenings
  const targets=goals(s,y,rows),average=mean(scores(s,d.slice(0,7)+'-01',d))
  const priorities=reviews.find(r=>r.date===shift(d,-1))?.answers[4]
  const weekly=s.extras.priorities.find(p=>p.date===monday(d))?.text
  const sunday=weekday(d)===6
  const widgets:Record<Widget,()=>string>={
    daily:()=>`<section class="st-hero">
      <div class="st-ring" style="--pct:${rate}%"><strong>${rate}%</strong></div>
      <div><span class="st-kicker">Daily progress</span><h2>${list.length?done+' of '+list.length+' complete':'A clear schedule'}</h2>
      <p>${list.length?(open.length?'Take one activity at a time.':'You finished your checklist.'):'Pick your first activity for today.'}</p></div>
      ${nav('today','Open today','outline')}${landscape()}${skyBadge()}</section>`,
    pulse:()=>pulseWidget(s,d,rows),
    stats:()=>stats(metric('Time left free',`<span id="free-now">${time(remaining(s,d)*60000)}</span>`,'Week-act estimate'),
      metric('Current streak',record.current,'Fully completed days'),metric('Journal average',average,'This month · out of 10'),metric('Days left',daysLeft(d),'After today in '+y)),
    top:()=>card('Top three',top.map((i,n)=>row(`<div class="row"><b class="st-num">${n+1}</b><div>${i.favorite?icon('star',15)+' ':''}<strong>${e(i.title)}</strong><p>${e([getItem(s,i.parent)?.title,routineTime(s,i,d)].filter(Boolean).join(' · '))}</p></div></div>`,
      `<div class="row tight">${start('a/'+i.id,i.title)}${ib('toggle','Complete '+i.title,'check',idAttr(i.id)+` data-date="${d}"`,'outline')}</div>`)).join('')||
      empty(list.length?'All done for today.':'Star activities in Today to bring them here.'),nav('today','Today','plain')),
    evening:()=>card('Reflection',`${priorities?'<p>From last night</p>'+text(priorities):''}${weekly?'<p>This week</p>'+text(weekly):''}
        <p>${reviews.some(r=>r.date===d)?'Your evening review is saved.':'What made today worth remembering?'}</p>
        <div class="st-actions">${button('evening','Evening review','pen',`data-date="${d}"`,'outline')}${nav('journal','Journal','plain')}</div>`),
    goals:()=>card('Goals · '+y,targets.map(({i,rate,label})=>`<button class="st-goal" data-act="metric" ${idAttr(i.id)}>
      <span>${e(i.title)} <small>${e(label)}</small></span><b>${rate}%</b>${meter(rate)}</button>`).join('')||empty('Add a goal to this year to see progress here.'),
    button('year-now','Year plan','grid','','plain')),
    live:()=>liveWidget(s,d),tree:()=>treeWidget(s,d),quote:()=>visionWidget(s),money:()=>finance(s,d.slice(0,7))
  }
  if(s.studio.dashboard.minimal)return head('Today',formatDay(d),launch(s,d))+`<div class="st-stack p-minimal">
    ${widgets.daily()}${pilotHint(s,d)}<div class="st-grid x-dashboard"><div class="x-half">${widgets.live()}</div><div class="x-half">${widgets.top()}</div></div></div>`
  return head('Dashboard',formatDay(d),launch(s,d))+`
  <div class="st-stack">
    ${pilotHint(s,d)}
    ${sunday?`<div class="st-banner">${row('<strong>Your weekly review is ready</strong><p>Reflect on this week and plan the next.</p>',nav('review','Review','primary'))}</div>`:''}
    <div class="st-grid x-dashboard">${s.studio.widgets.filter(w=>w.visible).map(w=>
      `<div class="${w.wide?'x-wide':'x-half'}">${widgets[w.key]()}</div>`).join('')}</div>
    <div class="x-shortcuts">${nav('smart','Smart Day','plain')}${tool('now','What now?','spark','','plain')}${tool('log','Log time','plus','','plain')}${nav('explore','Explore','plain')}${historyButtons()}</div>
  </div>`
}

function compareTable(rows:ReturnType<typeof comparison>){
  return rows.length?`<div class="st-table"><div><b>Activity</b><b>Plan</b><b>Logged</b></div>${rows.map(r=>
    `<div><span>${e(r.title)}${r.plan?meter(percent(r.actual,r.plan)):''}</span><span>${r.plan?time(r.plan):'—'}</span><strong>${time(r.actual)}</strong></div>`).join('')}</div>`:empty('Your planned and logged activities will appear here.')
}
export function focusPage(s:State,d:string,chosen:string){
  const x=s.extras,t=x.timer,targets=new Map<string,string>()
  for(const i of checklist(s,d)) targets.set('a/'+i.id,i.title)
  for(const b of s.weekAct) targets.set(keyFor(b),subject(s,keyFor(b))!)
  for(const i of s.items.filter(i=>!i.archived&&i.kind!=='ambition').sort((a,b)=>Math.abs(a.year-yearOf(d))-Math.abs(b.year-yearOf(d))))
    if(!targets.has('a/'+i.id)) targets.set('a/'+i.id,i.title+' · '+i.year)
  const logs=x.sessions.slice().reverse()
  return head('Focus','Time tracker',`<div class="st-actions">${tool('log','Log time','plus')}${ib('fullscreen','Toggle fullscreen','expand','','outline')}</div>`)+`<div class="st-stack">
    <section class="st-focus card" data-scene="${s.studio.flow.scene}">
      ${focusOptions(s)}
      <span class="eyebrow" data-phase>${t?t.started?'In focus':'Paused':'Ready when you are'}</span>
      <strong class="st-clock" data-timer>${clockText(t?elapsed(t):0)}</strong>
      ${t?`<h2>${e(t.title)}</h2><div class="st-actions">${button(t.started?'pause':'resume',t.started?'Pause':'Resume','clock','','outline')}
        ${button('finish-focus','Finish & log','check','','primary')}</div>
        ${button('cancel-focus','Discard timer','','','plain danger')}`:
      targets.size?`<form id="start-focus" class="stack"><select aria-label="Activity" name="activity">${[...targets].map(([key,title])=>option(key,title,chosen===key)).join('')}</select>
      ${submit('Start focus')}</form>`:`<p>Add an activity first.</p>${nav('weekact')}`}
      <p>${t?'The timer continues while the app is closed.':'Start a timer for a plan item or a personal Week-act activity.'}</p>
    </section>
    <div class="st-grid">${card('Today',compareTable(comparison(s,[d],true)))}
    ${card('Recent sessions',logs.slice(0,20).map(f=>row(`<strong>${e(f.title)}</strong><p>${formatDay(f.date,'brief')} · ${clockText(f.ms)}${s.studio.logs.some(r=>r.id===f.id)?' · '+s.studio.logs.find(r=>r.id===f.id)!.interruptions+' pauses':''}</p>`,
      ib('delete-session','Move session to trash','trash',idAttr(f.id)))).join('')||empty('Finish a session to log your time.'))}</div></div>`
}
export function insights(s:State,month:string,today:string){
  const v=monthStats(s,month,today),y=yearOf(month)
  const best=v.weekdays.map((r,n)=>({...r,n})).filter(r=>r.total).sort((a,b)=>b.rate-a.rate||b.done-a.done)[0]
  const counts=v.items.filter(v=>v.total||v.skips)
  const ranked=counts.filter(r=>r.total>r.done||r.skips).sort((a,b)=>b.skips+b.total-b.done-(a.skips+a.total-a.done))
  const highs=counts.filter(r=>r.high).sort((a,b)=>b.high-a.high)
  const bars=(labels:string[],rows:typeof v.weekdays)=>`<div class="st-bars">${rows.map((r,n)=>`<div><small>${r.total?r.rate+'%':'—'}</small><div title="${r.done} / ${r.total}"><i style="height:${r.rate}%"></i></div><b>${labels[n]}</b></div>`).join('')}</div>`
  return head('Insights','Patterns & records',`<input type="month" id="insight-month" aria-label="Review month" value="${month}" min="1000-01" max="${today.slice(0,7)}">`)+`<div class="st-stack">
    ${stats(metric('Completion',v.total.total?v.total.rate+'%':'—',v.total.done+' of '+v.total.total+' scheduled'),metric('Top weekday',best?weekdays[best.n]:'—',best?best.done+' of '+best.total+' complete':'No schedule'),
    metric('Focus time',time([...v.invested.values()].reduce((a,b)=>a+b,0)),'Logged this month'),metric('Journal',mean(scores(s,month+'-01',month+'-31')),'Average out of 10'))}
    <div class="st-grid">
      ${card('By weekday',bars(weekdays,v.weekdays))}
      ${card('Time by goal',[...v.invested].sort((a,b)=>b[1]-a[1]).map(([id,ms])=>row(e(getItem(s,id)?.title||'Personal activities'),'<b>'+time(ms)+'</b>')).join('')||empty('Log time in Focus to see your breakdown.'))}
    </div>
    ${card('Discipline · '+y,bars(months,v.months)+'<p>Completed ÷ scheduled. Days off and skipped occurrences are excluded.</p>')}
    <div class="st-grid">
      ${card('Missed or skipped',ranked.slice(0,6).map(r=>row(e(r.i.title),`<small>${r.total-r.done} open · ${r.skips} skipped</small>`)).join('')||empty('No missed or skipped activities.'))}
      ${card('On high-rated days',highs.slice(0,6).map(r=>row(e(r.i.title),`<small>${r.high} / ${r.rated} days</small>`)).join('')+
        '<p>Days rated 8–10 out of rated days you completed each activity. These are associations only.</p>')}
    </div>
    ${personal(s,today)}
    ${card('Week-act vs logged time',`<p>Saved plans through today, compared with finished timers and manual logs.</p>${compareTable(v.compare)}`,nav('audit','Time Audit','plain'))}
    ${card('Personal records · '+y,`<p>Through today. Unscheduled days and planned breaks preserve streaks. Today can still be completed.</p>${v.items.filter(r=>r.record.total).map(({i,record:r})=>
      row(`<strong>${e(i.title)}</strong><p>${r.done} completions · ${r.rate}% consistency</p>`,`<div class="st-right"><b>${r.current} in a row</b><p>Best · ${r.best}</p></div>`)).join('')||empty('Schedule an activity to start a streak.')}`)}
  </div>`
}
export function reviewPage(s:State,day:string,today:string){
  const v=weekReport(s,day,today),delta=v.now.rate-v.prev.rate
  const group=(done:boolean)=>{
    const groups=new Map<string,number>()
    for(const r of v.week) if(r.done===done) groups.set(r.item,(groups.get(r.item)||0)+1)
    return [...groups].map(([id,n])=>row(e(getItem(s,id).title),'<b>× '+n+'</b>')).join('') || empty(done?'No completions yet.':'Nothing outstanding.')
  }
  return head('Weekly review',formatDay(v.start,'brief')+' – '+formatDay(v.end,'short'),
   `<div class="row tight">${ib('report-prev','Previous week','left')}${button('report-now','This week','','','outline')}${ib('report-next','Next week','right',v.next>today?'disabled':'')}</div>`)+`<div class="st-stack">
    ${stats(metric('Complete',v.now.total?v.now.rate+'%':'—',v.now.done+' of '+v.now.total),metric('vs last week',v.prev.total&&v.now.total?(delta>0?'+':'')+delta+' pp':'—','Completion rate'),
      metric('Journal average',v.average,'Out of 10'),metric('Focus time',time(v.focused),'Finished sessions'))}
    ${v.best?`<div class="st-banner">${row('<strong>Best day · '+formatDay(v.best.date,'brief')+' · '+v.best.score+'/10</strong>'+text(v.best.note.slice(0,220)),
      button('jr-open','Read','book',`data-date="${v.best.date}"`,'outline'))}</div>`:''}
    <div class="st-grid">${card('Completed',group(true))}${card('Still open',group(false))}</div>
    ${card('Next week',`<p>Starts ${formatDay(v.next,'short')}</p>${text(v.priorities)||''}
      ${checklist(s,v.next).filter(i=>i.favorite).map(i=>row(e(i.title),icon('star',16))).join('')}`,
      button('priorities','Priorities','pen',`data-date="${v.next}"`,'outline'))}
  </div>`
}
export function ideasPage(s:State,filter:string){
  const list=s.extras.ideas.filter(v=>!filter||v.category===filter)
  return head('Brain Dump','A place for loose thoughts',button('idea','Capture','plus','','primary'))+`<div class="st-stack">
    <div class="st-actions">${['',...categories].map(c=>button('filter-ideas',c||'All','',idAttr(c)+` aria-pressed="${filter===c}"`,'outline small')).join('')}</div>
    <div class="st-grid">${list.map(v=>`<article class="card st-card st-idea"><header><span class="eyebrow">${v.category} · ${formatDay(v.date,'brief')}</span>${ib('idea','Edit thought','pen',idAttr(v.id))}</header>
      ${text(v.text)}<div class="st-actions">${button('convert','Make action','arrow',idAttr(v.id),'outline small')}${ib('delete-idea','Move to trash','trash',idAttr(v.id))}</div></article>`).join('')||empty('Capture an idea, a book, or something to do later.')}</div></div>`
}

const prompts=['What did I accomplish?','What could I do better?','What did I learn?','What am I grateful for?','Priorities for tomorrow']
const area=(name:string,label:string,value='')=>`<label>${label}<textarea name="${name}" maxlength="2000" rows="3">${e(value)}</textarea></label>`
const form=(name:string,title:string,body:string,save:string,id='')=>heading(title)+`<form class="stack st-form" id="${name}" ${idAttr(id)}>${body}${submit(save)}</form>`
export function eveningForm(s:State,d:string){
  const old=s.extras.evenings.find(r=>r.date===d)
  return form('evening','Evening review',`<p>${formatDay(d)}</p><div class="st-feelings">${['Energy','Focus','Mood'].map((label,i)=>
    `<label>${label}<select name="score">${sequence(11).map(n=>option(String(n),n?String(n):'—',old?.scores[i]===n)).join('')}</select></label>`).join('')}</div>
    ${prompts.map((label,i)=>area('answer',label,old?.answers[i])).join('')}
    ${old?button('delete-evening','Move review to trash','trash',idAttr(d),'plain danger'):''}`,'Save reflection',d)
}
export function priorityForm(s:State,d:string){
  return form('priorities','Week of '+formatDay(d,'short'),area('priorities','My priorities',s.extras.priorities.find(p=>p.date===d)?.text),'Save priorities',d)
}
export function ideaForm(s:State,id:string){
  const old=s.extras.ideas.find(v=>v.id===id)
  return form('idea',old?'Edit thought':'Capture a thought',area('text','What’s on your mind?',old?.text)+
    `<label>Category<select name="category">${categories.map(c=>option(c,c,c===old?.category)).join('')}</select></label>`,'Save thought',id)
}
export function convertForm(s:State,id:string){
  const goals=s.items.filter(i=>i.kind==='goal'&&!i.archived&&slots.some(slot=>!position(s,i.year,'action',slot,i.id)))
  if(!goals.length) return heading('Make action')+`<div class="stack"><p>Create a supporting goal with a free action slot first. Your thought stays in Brain Dump.</p>${nav('plan')}</div>`
  return form('convert','Make action',`<p>The full thought will move to the action notes.</p><label>Supporting goal<select name="parent">${goals.map(i=>option(i.id,i.year+' · '+i.title,false)).join('')}</select></label>`,'Move to Year plan',id)
}
export function metricForm(s:State,id:string){
  const m=s.extras.metrics.find(v=>v.item===id)
  return form('metric','Measurable target',`<p>${e(getItem(s,id).title)}</p>
    <div class="time-fields"><label>Current<input inputmode="decimal" name="current" required value="${m?.current??0}"></label>
    <label>Target<input inputmode="decimal" name="target" required value="${m?.target??''}"></label></div>
    <label>Unit<input name="unit" maxlength="30" required placeholder="books, km, hours…" value="${e(m?.unit||'')}"></label>
    ${m?button('no-metric','Use checklist progress','','data-id="'+id+'"','plain'):''}`,'Save target',id)
}
export function appearance(s:State){
  const x=s.extras
  return heading('Appearance & navigation')+`<div class="stack st-form">
    <label>Display<select id="st-mode">${['light','dark','auto'].map(k=>option(k,k==='auto'?'System':k[0].toUpperCase()+k.slice(1),x.mode===k)).join('')}</select></label>
    <div class="st-actions">${accents.map(k=>button('accent',k,'',idAttr(k)+` aria-pressed="${k===x.accent}" data-accent="${k}"`,'outline st-color')).join('')}</div>
    <label class="row"><input type="checkbox" id="st-motion" ${x.motion?'checked':''}> Subtle animations</label>
    <p>The first four visible sections appear on your phone. Hidden sections are still available in search.</p>
    <div>${x.order.map((k,i)=>row(`${icon(pageIcons[k],18)} &nbsp; ${pages[k]}`,`<div class="row tight">${k==='home'?'':ib('z-visible',(s.plus.hidden.includes(k)?'Show ':'Hide ')+pages[k],s.plus.hidden.includes(k)?'hide':'eye',idAttr(k))}${ib('nav-up','Move '+pages[k]+' up','up',idAttr(k)+(i?'':' disabled'))}
      ${ib('nav-down','Move '+pages[k]+' down','down',idAttr(k)+(i===x.order.length-1?' disabled':''))}</div>`)).join('')}</div>
    ${button('close','Done','check','','primary')}</div>`
}
export function bin(s:State){
  const trash=s.extras.trash.map(r=>{
    const v=r.value
    const name='title' in v?v.title||('item' in v?getItem(s,v.item)?.title:''):'text' in v?v.text.slice(0,120):v.date
    return row(`<strong>${e(name||r.kind)}</strong><p>${r.kind} · ${r.date}</p>`,button('recover','Restore','loop',idAttr(r.id),'outline small'))
  }).join('')
  return heading('Trash & archives')+`<div class="stack"><p>The last 40 removed entries are kept here. Restore a goal before its actions.</p>
    <div>${trash||empty('Trash is empty.')}</div><h3>Archived plan items</h3>
    <div>${s.items.filter(i=>i.archived).map(i=>row(`${e(i.title)}<p>${i.year} · ${i.kind}</p>`,button('recover','Restore','loop',idAttr(i.id),'outline small'))).join('')||empty('No archived items.')}</div>
    <p class="form-error" role="alert"></p></div>`
}
