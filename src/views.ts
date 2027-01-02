import type {State} from './model.ts'
import {getItem,timeLabel} from './model.ts'
import {pages,pageIcons} from './extras.ts'
import type {Page} from './extras.ts'
import {weekDates,monday,percent,time,subject} from './stats.ts'
import {weekday,shift,formatDay,yearOf,pad,sequence,months} from './dates.ts'
import {escape as e,heading,ib,button,icon,option,idAttr} from './ui.ts'
import {planDay,whatNow,choices,recovery,clockAt,nowMinute,auditRows} from './planner.ts'
import {game,balance,pace,habitStats,pixels,pixelModes,observations} from './lifestyle.ts'
import {tables} from './reports.ts'
import {trophies} from './features.ts'

export const tool=(name:string,label:string,glyph='',id='',cls='outline')=>button('z-'+name,label,glyph,idAttr(id),cls)
export const mini=(name:string,label:string,glyph:string,id='',extra='')=>ib('z-'+name,label,glyph,idAttr(id)+' '+extra)
export const form=(k:string,title:string,body:string,save='Save',id='')=>heading(title)+`<form class="stack st-form" data-tool="${k}" ${idAttr(id)}>${body}
  <p class="form-error" role="alert"></p><button class="btn primary" type="submit">${save}</button></form>`
const card=(title:string,body:string,controls='',cls='')=>`<section class="card st-card ${cls}"><header><h2>${title}</h2>${controls}</header>${body}</section>`
const info=(v:string)=>`<p>${v}</p>`
const nav=(p:Page)=>button('nav',pages[p],pageIcons[p],`data-page="${p}"`,'plain')
const header=(title:string,text:string,controls='')=>`<header class="page-head st-head"><div><div class="eyebrow">${text}</div><h1>${title}</h1></div><div class="st-actions">${controls}</div></header>`
const meter=(v:number)=>`<div class="st-meter"><i style="width:${Math.min(100,v)}%"></i></div>`
const split=(left:string,right:string)=>`<div class="st-row"><div>${left}</div><div>${right}</div></div>`
const tabs=(name:string,keys:string[],pick:number)=>`<div class="z-tabs">${keys.map((v,n)=>button('z-'+name,v,'',idAttr(String(n))+` aria-pressed="${n===pick}"`)).join('')}</div>`
const mins=(v:number)=>timeLabel({minutes:v})||'0 min'
const decimal=(v:number)=>Number(v.toFixed(2)).toLocaleString('en-US',{maximumFractionDigits:2})
const check=(k:string,label:string,on:boolean)=>`<label class="row"><input type="checkbox" name="${k}" ${on?'checked':''}>${label}</label>`
const numeric=(k:string,label:string,n:number)=>`<label>${label}<input type="text" inputmode="numeric" name="${k}" pattern="[0-9]+" required value="${n}"></label>`
const when=(k:string,label:string,n:number,optional=false)=>`<label>${label}<input type="time" name="${k}" ${optional?'':'required'} value="${n>=0?clockAt(n):''}"></label>`
const picker=(k:string,label:string,data:Map<string,string>,selected='',skip='')=>`<label>${label}<select name="${k}">${skip?option('',skip,!selected):''}${[...data].map(([key,title])=>option(key,title,selected===key)).join('')}</select></label>`
const pickActivity=(s:State,k:string,selected='',skip='')=>picker(k,'Activity',choices(s),selected,skip)
const effortLabels=['Light','Moderate','Demanding']
const energies=(key:string,label:string,level:number)=>`<label>${label}<select name="${key}">${effortLabels.map((t,i)=>option(String(i+1),t,i+1===level)).join('')}</select></label>`
const startFocus=(key:string,title:string)=>ib('focus-pick','Focus on '+title,'clock',idAttr(key))
export const launch=(s:State,today:string)=>{
  if(s.studio.dashboard.minimal)return `<div class="z-launch">${button('x-minimal','Full dashboard','layout','','outline')}${button('x-quick','Quick Add','plus','','primary')}</div>`
  const current=s.plus.game.enabled?game(s,today):null
  return `<div class="z-launch">${current?tool('tab','Level '+current.level+' · '+current.xp+' XP','star','4','z-level'):''}
    ${ib('x-layout','Customize dashboard','layout','','outline')}${ib('x-minimal','Minimal Mode','moon','','outline')}${button('nav','Focus','play','data-page="focus"','outline')}${button('x-quick','Quick Add','plus','','primary')}</div>`
}
export function smartPage(s:State,d:string,today:string,from:number){
  const v=planDay(s,d,from),c=s.plus.plan
  const activities=v.timeline.map(r=>{
    const n=v.pending.indexOf(r)
    return `<article class="z-slot ${r.done?'complete':''}" style="--slot:${r.color}" ${r.fixed?'':`draggable="true" data-move="${r.key}"`}>
      <time>${clockAt(r.start)}<small>${clockAt(r.end)}</small></time>
      <div class="z-task"><strong>${r.done?'✓ ':r.favorite?'★ ':''}${e(r.title)}</strong>
        <p>${r.fixed?'Fixed':effortLabels[r.effort-1]} · ${mins(r.minutes)}${r.conflict?' · <b role="alert">Overlap</b>':''}</p></div>
      <div class="row tight">${r.fixed?'':mini('up','Earlier','up',r.key,n===0?'disabled':'')+mini('down','Later','down',r.key,n===v.pending.length-1?'disabled':'')}
      ${r.task?ib('toggle',r.done?'Uncheck':'Complete','check',idAttr(r.key.slice(2))+` data-date="${d}" ${d>today?'disabled':''}`,r.done?'z-yes':''):''}
      ${mini('slot','Activity options','more',r.key)}</div></article>`
  }).join('')
  return header('Smart Day',formatDay(d),tool('now','What now?','spark','','primary')+mini('plan','Planning preferences','gear'))+`<div class="st-stack">
    <div class="z-daybar"><input type="date" id="z-date" value="${d}" min="${today}" aria-label="Plan date">
    ${d===today?button('x-pilot','Autopilot','spark','','outline small')+tool('recalc',from?'Show full day':'Plan from now','loop','','outline small'):tool('back-today','Today','calendar','','outline small')}
      ${tool('recovery','Recovery plan','flag','','outline small')}${tool('calendar','Calendar file','calendar',d,'plain small')}</div>
    <div class="z-grid">${card('Your timeline',activities||info('Add a task in Today or create a block in Week-act.'),
      `<span class="z-tag">${mins(v.free)} open</span>`,'z-timeline')}
      <div class="st-stack">${card('Planning window',`<strong class="z-figure">${clockAt(c.start)} – ${clockAt(c.end)}</strong>
        <p>${c.gap} min between flexible tasks · ${c.minutes} min by default. Fixed times stay in place.</p>
        <p>Drag flexible activities or use the arrows. Start times are suggestions. Log time separately.</p>
        <div class="st-actions">${tool('reset-order','Reset order','loop','','plain small')}${nav('weekact')}</div>`)}
      ${v.deferred.length?card('Set aside for today',info('Energy mode · Still available in Today.')+v.deferred.map(r=>split(e(r.title),mins(r.minutes))).join(''),d===today?button('x-energy','Energy','sun','','plain'):''):''}
      ${card('Needs more time',v.missing.map(r=>split('<b>'+e(r.title)+'</b><p>'+mins(r.minutes)+'</p>',
       mini('first','Plan first','up',r.key)+mini('slot','Options','more',r.key))).join('')||info('All flexible activities fit the available time.'))}
      ${card('Quick actions',`<div class="st-actions">${tool('log','Log time','plus')}${nav('today')}${tool('alerts','Reminders','clock')}</div>`)}
      </div></div></div>`
}
export function nowForm(s:State,d:string,minutes:number,energy:number){
  const v=whatNow(s,d,nowMinute(),minutes,energy)
  const result=v.busy?info('In progress until '+clockAt(v.busy.end)+' · '+e(v.busy.title)):
    info('Up to '+mins(v.available)+' before your next commitment or planning limit.')+
      (v.suggestions.slice(0,4).map(r=>split('<b>'+e(r.title)+'</b><p>'+mins(r.minutes)+' · '+effortLabels[r.effort-1]+'</p>',startFocus(r.key,r.title))).join('')||
      info('No activity fits. Take a break or adjust your time and energy.'))
  return form('now','What now?',`<div class="time-fields">${numeric('minutes','Available minutes',minutes)}${energies('energy','Effort I can handle',energy)}</div><div class="hint">${result}</div>`,'Update suggestions')
}
export function planForm(s:State){
  const c=s.plus.plan
  return form('plan','Planning preferences',`<div class="time-fields">${when('start','Start',c.start)}${when('end','End',c.end)}</div>
    ${numeric('gap','Break in minutes · 0–60',c.gap)}${numeric('minutes','Default activity length · 1–720 min',c.minutes)}`)
}
export function slotForm(s:State,key:string){
  return form('effort','Activity options',`<h3>${e(subject(s,key)||'')}</h3>${energies('effort','Effort needed',s.plus.priorities.find(p=>p.key===key)?.effort||2)}
    ${button('focus-pick','Open Focus','clock',idAttr(key),'outline')}${tool('log','Log time','plus',key)}`,'Save effort',key)
}
export function logForm(s:State,today:string,key:string){
  if(!choices(s).size)return heading('Log time')+info('Create a Week-act block or plan item first.')+nav('weekact')
  return form('log','Log time',pickActivity(s,'activity',key)+`<label>Date<input type="date" name="date" value="${today}" max="${today}" required></label>${numeric('minutes','Minutes',30)}
    <p>Include sleep and activities you did without the Focus timer. Avoid double counting. Recent entries can be removed in Focus.</p>`,'Add time')
}
export function recoveryForm(s:State,today:string,max:number){
  const {recent,result}=recovery(s,today,max)
  return form('recover','Recovery plan',`<p>${recent.length} open occurrences from the last 14 days. Choose extra sessions for the next seven days in the same plan year. The original history stays intact.</p>
    <div class="st-actions">${[1,2,3].map(n=>tool('load',n+' / day','',String(n),n===max?'primary small':'outline small')).join('')}</div>
    ${result.map(v=>`<label class="row hint"><input name="proposal" value="${v.item}@${v.date}" type="checkbox" checked><span>${e(getItem(s,v.item).title)}<br><small>${formatDay(v.date,'brief')} → ${formatDay(v.to,'brief')}</small></span></label>`).join('')||info('No flexible tasks fit these dates. Fixed activities stay in place.')}`,'Schedule selected')
}
export function auditPage(s:State,day:string,today:string){
  const dates=weekDates(day).filter(d=>d<=today),{rows,known}=auditRows(s,dates)
  const planned=rows.reduce((n,r)=>n+r.plan,0),logged=rows.reduce((n,r)=>n+r.actual,0)
  return header('Time Audit',formatDay(monday(day),'brief')+' – '+formatDay(dates.at(-1)!,'short'),tool('log','Log time','plus','','primary')+mini('export','Export','download'))+
   `<div class="st-stack"><div class="z-daybar">${mini('audit-prev','Previous week','left')}${tool('audit-now','This week','','','outline small')}
    ${mini('audit-next','Next week','right','',shift(monday(day),7)>today?'disabled':'')}<input type="date" id="z-audit" aria-label="Review week" max="${today}" value="${day}"></div>
    <div class="st-hero"><div><span class="st-kicker">Week-act</span><h2>${known?time(planned):'—'}</h2></div>
    <div><span class="st-kicker">Logged</span><h2>${time(logged)}</h2></div><div><span class="st-kicker">Days with plans</span><h2>${known} / ${dates.length}</h2></div></div>
    ${card('Activity breakdown',`<p>Saved Week-act versions through today · Focus and manual logs. Earlier days without a saved plan have no estimate.</p>
    <div class="z-audit"><div><b>Activity</b><b>Plan</b><b>Actual</b><b>Gap</b></div>${rows.map(r=>`<div><span>${e(r.title)}${r.plan?meter(percent(r.actual,r.plan)):''}</span><span>${r.plan?time(r.plan):'—'}</span><b>${time(r.actual)}</b>
    <span>${r.plan&&known===dates.length?(r.actual<r.plan?'−':r.actual>r.plan?'+':'')+time(Math.abs(r.actual-r.plan)):'—'}</span></div>`).join('')}</div>`)}
    ${card('By day',dates.map(d=>{
      const a=auditRows(s,[d])
      const ms=a.rows.reduce((n,r)=>n+r.actual,0)
      return split(formatDay(d,'brief'),time(ms)+' logged · '+(a.known?time(a.rows.reduce((n,r)=>n+r.plan,0)):'—')+' planned')
    }).join(''))}</div>`
}
export function personal(s:State,today:string){
  const v=observations(s,today)
  return card('Personal insights',v.map(t=>`<div class="hint">${e(t)}</div>`).join('')+info('Last 90 days. Comparisons appear when both groups have at least three observations. Patterns alone cannot explain a result.'),tool('sleep','Sleep activity','clock','','plain small'))
}

function radar(s:State,d:string){
  const axes=balance(s,d)
  const point=(n:number,v:number)=>[164+126*v*Math.sin(n*Math.PI/4),164-126*v*Math.cos(n*Math.PI/4)].map(f=>f.toFixed(2))
  const poly=(v:number[])=>v.map((x,n)=>point(n,x).join(',')).join(' ')
  return card('Life Balance',`<p>Logged time since Monday against your own weekly targets. Assign activities to each area to begin.</p>
    <div class="z-radar"><svg viewBox="0 0 328 328" role="img" aria-label="Weekly balance radar">
    ${[1,.75,.5,.25].map(v=>`<polygon stroke="var(--line)" fill="none" points="${poly(axes.map(()=>v))}"/>`).join('')}
    ${axes.map((v,n)=>`<path d="M164 164L${point(n,1).join(' ')}" stroke="var(--line)"/><text x="${point(n,1.18)[0]}" y="${point(n,1.18)[1]}" fill="currentColor" text-anchor="middle" dy="5">${n+1}</text>`).join('')}
    <polygon points="${poly(axes.map(v=>v.score/100))}" fill="var(--primary)" fill-opacity=".19" stroke="var(--primary)" stroke-width="2.5"/>
    ${axes.map((v,n)=>`<circle cx="${point(n,v.score/100)[0]}" cy="${point(n,v.score/100)[1]}" r="4" fill="var(--primary)"/>`).join('')}</svg>
    <div>${axes.map((v,n)=>`<button data-act="z-domain" data-id="${n}" class="z-axis"><b class="st-num">${n+1}</b><span>${e(v.title)}<small>${v.keys.length?mins(v.actual)+' / '+mins(v.minutes):'Choose activities'}</small></span><b>${v.keys.length?v.score+'%':'+'}</b></button>`).join('')}</div></div>`)
}
function yearGrid(s:State,d:string,year:number,mode:number){
  const values=pixels(s,year,d,mode)
  return card('Year in Pixels',tabs('mode',pixelModes,mode)+`
    <div class="st-actions">${mini('year-back','Previous year','left','',year<=1000?'disabled':'')}<b>${year}</b>${mini('year-forward','Next year','right','',year>=yearOf(d)?'disabled':'')}
      ${tool('compact','Month view','','','outline small')}${mode===3?tool('sleep','Sleep activity','clock','','outline small'):''}</div>
    <p>${['Daily journal rating','Checklist completion','Evening energy','Hours logged for your sleep activity','Logged hours excluding sleep'][mode]} · Select a day for details.</p>
    <div class="z-pixels z-compact">${months.map((m,i)=>{
      const month=values.filter(v=>Number(v.date.slice(5,7))===i+1)
      return `<div><b>${m}</b><div>${month.map((v,n)=>`<button type="button" class="tone-${v.tone}" data-act="z-pixel" data-id="${v.date}" aria-label="${formatDay(v.date)} · ${v.label}" data-tip="${formatDay(v.date,'brief')} · ${v.label}" ${v.date>d?'disabled':''} ${n===0?'style="grid-column-start:'+(weekday(v.date)+1)+'"':''}>${n+1}</button>`).join('')}</div></div>`
    }).join('')}</div><div class="z-scale">No data ${sequence(6).map(n=>`<i class="tone-${n}"></i>`).join('')} High</div>`)
}
export function pixelDetail(s:State,d:string){
  const item=s.journal.find(v=>v.date===d)
  return heading(formatDay(d,'brief'))+`<div class="stack"><div>${pixelModes.map((label,n)=>split(label,'<strong>'+pixels(s,yearOf(d),d,n).find(v=>v.date===d)!.label+'</strong>')).join('')}</div>
    ${info(e(item?.note.slice(0,320)||''))}${button('jr-open','Read journal','book',`data-date="${d}"`,'outline')}
    ${button('date','Open day','calendar',`data-date="${d}"`,'primary')}</div>`
}
function targets(s:State,d:string){
  const all=s.extras.metrics.filter(m=>!getItem(s,m.item).archived)
  return `<div class="st-stack">${all.map(m=>{
    const i=getItem(s,m.item),p=pace(s,m,d)
    return card(e(i.title)+' · '+i.year,`<div class="z-target"><strong class="z-figure">${decimal(m.current)} / ${decimal(m.target)} ${e(m.unit)}</strong>${meter(percent(m.current,m.target))}</div>
      <p>${p.left===0?'Goal reached':p.remaining?'Aim for '+decimal(p.daily)+' per day · '+decimal(p.monthLeft)+' still needed this month':'Deadline passed'} · Due ${formatDay(p.end,'short')}</p>
      <p>${p.left?(p.eta?'Projected finish · '+formatDay(p.eta,'short'):'A forecast needs progress logged on two separate days.'):'Your current target is complete.'}</p>
      <div class="z-quarters">${p.quarter.map((q,n)=>`<div><strong>Q${n+1} · ${decimal(q)}</strong>${p.monthly.slice(n*3,n*3+3).map((v,j)=>`<small>${months[n*3+j]} · ${v.target?decimal(v.achieved)+' / '+decimal(v.target):'—'}</small>`).join('')}</div>`).join('')}</div>
      <p>Progress fills monthly targets in order through the deadline. Daily pace adapts to the remaining amount.</p>`,
      button('metric','Update','pen',idAttr(i.id),'outline small'))
  }).join('')||card('Milestones',info('Open a goal in Year plan and choose Measurable target to see your monthly and quarterly targets here.'),nav('plan'))}</div>`
}
function habits(s:State,d:string){
  return `<div class="st-stack">${card('Bad habits',info('Log days when an unwanted habit occurred. Unmarked days count as days without it, including today. Tap a mark to edit it.'),tool('habit','Add habit','plus','','primary'))}
   <div class="st-grid">${s.plus.habits.map(h=>{
     const v=habitStats(h,d)
     return card(e(h.title),`<strong class="z-figure">${v.free} days free</strong>${meter(v.percent)}
       <p>Best · ${v.best} days &nbsp; / &nbsp; ${v.percent}% without this habit</p>
       <p>${v.recent} marked days in the last 7 days · ${v.previous} in the previous 7 days</p>
       ${tool('mark','Record or edit day','calendar',h.id)}
       <div class="z-marks">${v.marks.map(m=>`<button data-act="z-mark" data-id="${h.id}" data-date="${m.date}"><b>${formatDay(m.date,'short')}</b><p>${e(m.reason||'No note')}</p></button>`).join('')}</div>`,mini('habit','Edit habit','pen',h.id))
   }).join('')}</div></div>`
}
function awards(s:State,d:string){
  const g=game(s,d),cfg=s.plus.game
  return `<div class="st-stack">${card('Levels & rewards',info('Each completion earns 10 XP, a journal day earns 5 XP and a logged hour earns 15 XP. Each level takes 250 XP.'),
    tool('game',cfg.enabled?'Configure':'Enable','gear'))}
    ${cfg.enabled?`<div class="st-hero"><div><span class="st-kicker">Level ${g.level}</span><h2>${g.xp} XP</h2><p>${250-g.xp%250} to next level</p></div>
      <div><span class="st-kicker">Weekly challenge</span><h2>${g.weekly} / ${cfg.goal}</h2><p>${g.weekly>=cfg.goal?'Challenge complete':'Tasks completed'}</p></div></div>
    ${card('Medals',`<div class="z-badges">${g.badges.map(([title,on])=>`<span class="${on?'earned':''}">${icon('star',24)}${title}</span>`).join('')}
      ${trophies(s,d).map(([title,on,progress])=>`<span class="${on?'earned':''}">${icon('star',24)}${title}<small>${progress}</small></span>`).join('')}</div>`,button('x-wake','Log wake time','sun','','outline small'))}
    ${card('Rewards · '+g.available+' XP available',cfg.rewards.map(r=>split('<b>'+e(r.title)+'</b><p>'+r.xp+' XP</p>',r.claimed?info('Claimed '+r.claimed):
      button('z-claim','Claim','star',idAttr(r.id)+(r.xp>g.available?' disabled':''),'outline small'))).join('')||info('Choose something you look forward to.'),tool('reward','New','plus'))}`:''}</div>`
}
export function lifePage(s:State,d:string,tab:number,year:number,mode:number){
  return header('My life','Weekly balance & long-term goals',mini('find','Find','search')+mini('export','Export','download'))+
    `<div class="st-stack">${tabs('tab',['Balance','Year in Pixels','Milestones','Bad habits','Rewards'],tab)}
    ${tab===0?radar(s,d)+personal(s,d):tab===1?yearGrid(s,d,year,mode):tab===2?targets(s,d):tab===3?habits(s,d):awards(s,d)}</div>`
}
const titleInput=(text:string,value='')=>`<label>${text}<input name="title" maxlength="120" required value="${e(value)}"></label>`
export function otherForm(s:State,today:string,act:string,id:string,date:string){
  const p=s.plus
  switch(act){
    case 'domain':{
      const v=p.domains[Number(id)]
      return form(act,'Balance area',titleInput('Area',v.title).replace('120','40')+numeric('minutes','Weekly target in minutes',v.minutes)+
        `<div class="z-choices">${[...choices(s)].map(([k,t])=>`<label class="row"><input type="checkbox" name="keys" value="${k}" ${v.keys.includes(k)?'checked':''}>${e(t)}</label>`).join('')||info('Create activities first.')}</div>`,'Save area',id)
    }
    case 'habit':return form(act,'Habit to reduce',titleInput('Habit',p.habits.find(h=>h.id===id)?.title)+
      (id?'':`<label>Track from<input type="date" name="date" max="${today}" value="${today}" required></label>`),'Save habit',id)
    case 'mark':{
      const h=p.habits.find(h=>h.id===id)!,day=date||today,m=h.marks.find(v=>v.date===day)
      return form(act,'Record a day',info(e(h.title))+`<label>Date<input type="date" id="z-mark" name="date" min="${h.since}" max="${today}" value="${day}" required></label>
        <label>What triggered it?<textarea name="reason" maxlength="500">${e(m?.reason||'')}</textarea></label>
        ${m?button('z-unmark','Remove mark','trash',idAttr(id)+` data-date="${day}"`,'plain danger'):''}`,'Save mark',id)
    }
    case 'sleep':return form(act,'Sleep activity',pickActivity(s,'activity',p.sleep,'No sleep activity')+info('Choose the activity you log for sleep. Attribute manual sleep to the day you wake up.'))
    case 'game':return form(act,'Levels & rewards',check('enabled','Show levels and rewards',true)+numeric('goal','Weekly completion challenge',p.game.goal))
    case 'reward':return form(act,'Personal reward',titleInput('Reward')+numeric('xp','Cost in XP',250),'Add reward')
    case 'alerts':{
      const a=p.alerts
      return form(act,'Reminders',check('enabled','Enable reminders in Objself',a.enabled)+check('start','At activity start',a.start)+
       `<div class="time-fields">${when('unresolved','Unfinished tasks',a.unresolved,true)}${when('sleep','Bedtime',a.sleep,true)}</div>
       <div class="time-fields">${when('review','Evening review',a.review,true)}${when('week','Sunday report',a.week,true)}</div>
       <div class="time-fields">${when('quiet','Quiet from',a.quiet)}${when('wake','Quiet until',a.wake)}</div>
       <p>Clear a reminder time to disable it. Reminders run while the app is open. Equal quiet times allow alerts all day.</p>
       ${tool('notify','Allow device notifications','clock')}<p id="z-permission">${typeof Notification==='undefined'?'In-app messages only.':'Device permission · '+Notification.permission}</p>
       <p>For alerts when the app is closed, save settings first, then import a seven-day calendar file from Smart Day.</p>`)
    }
    case 'export':{
      const names=Object.keys(tables(s,today))
      return form(act,'Export reports',picker('format','Format',new Map([['xlsx','Excel · all sheets'],['csv','CSV · selected sheet'],['pdf','Print / Save as PDF']]))+
        picker('sheet','Sheet',new Map(names.map(n=>[n,n])))+info('Reports may include personal notes. Use Settings for a restorable backup.'),'Export')
    }
    case 'find':return heading('Find anything')+`<div class="stack"><input type="search" id="z-search" placeholder="Page, goal, idea or note…" aria-label="Search"><div id="z-results">${findResults(s,'')}</div></div>`
  }
  return ''
}
export function findResults(s:State,term:string){
  const match=(v:string)=>v.toLowerCase().includes(term.trim().toLowerCase())
  const out=s.extras.order.filter(k=>match(pages[k])).map(nav)
  if(term.trim()){
    for(const i of s.items)if(!i.archived&&match(i.title+' '+i.notes))out.push(button('item',e(i.title)+' · '+i.year,'target',idAttr(i.id),'plain'))
    for(const i of s.extras.ideas)if(match(i.text))out.push(button('idea',e(i.text.slice(0,90)),'note',idAttr(i.id),'plain'))
    for(const j of s.journal)if(match(j.date+' '+j.note))out.push(button('jr-open',j.date+' · '+e(j.note.slice(0,65)),'book',`data-date="${j.date}"`,'plain'))
    for(const r of s.extras.evenings)if(match(r.answers.join(' ')))out.push(button('evening','Review · '+r.date,'pen',`data-date="${r.date}"`,'plain'))
  }
  return out.slice(0,45).join('')||info('No matches.')
}
