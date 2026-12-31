import {localDay,shift,yearOf} from './dates.js'

const frame=document.querySelector('iframe')
const result=document.querySelector('#results')
const url='/?'+crypto.randomUUID()
const today=localDay(), past=shift(today,-1), year=yearOf(past)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const doc=()=>frame.contentDocument
const all=q=>[...doc().querySelectorAll(q)]
function find(q) {
  const el=all(q).find(n=>n.getClientRects().length)
  if(!el) throw Error('Missing '+q)
  return el
}
const act=name=>'[data-act="'+name+'"]'
const click=q=>{
  const el=find(q)
  if(el.disabled) throw Error('Disabled '+q)
  el.click()
}
const go=name=>click(act(name))
const nav=page=>click('[data-page="'+page+'"]')
function input(q,value,type='input') {
  const el=find(q)
  el.value=value
  el.dispatchEvent(new frame.contentWindow.Event(type,{bubbles:true}))
}
function assert(ok,label) {
  if(!ok) throw Error(label)
}
async function load() {
  const loaded=new Promise(done=>frame.onload=done)
  frame.src=url
  await loaded
  for(let n=0;n<100&&!all('h1').length;n++) await wait(30)
  find('h1')
}
const lines=[]
const pass=label=>{lines.push('✓ '+label);result.textContent=lines.join('   ')}
function setYear() {
  if(!all('#year option').some(o=>o.value===String(year))) {
    nav('today')
    input('#day',past,'change')
    go('create-plan')
  }
  input('#year',year,'change')
}
function add(name) {
  go('add-goal')
  input('#editTitle',name)
  click('#edit [type=submit]')
}
function track(title,color) {
  go('track')
  const option=all('#link option').find(o=>o.textContent.startsWith(title))
  input('#link',option.value)
  click('[data-color="'+color+'"]')
  click('#tracker [type=submit]')
}
function check(name) {click('[role=checkbox][aria-label="'+name+'"]')}
const heat=()=>all('.square[data-date="'+past+'"]').map(el=>el.style.getPropertyValue('--fill').toUpperCase())
function verify(n,gym,read) {
  const expected=[['#E9EDEB','#B9EACB','#78D39D','#36AB70'][n],gym?'#3478E5':'#E9EDEB',read?'#8557CD':'#E9EDEB']
  assert(heat().join()===expected.join(),'Colors '+heat()+' vs '+expected)
  const summary=all('dialog[open] p')[0]
  assert(summary?.textContent===n+' of 3 complete','Day summary '+summary?.textContent)
}
async function run(){
  await load()
  assert(find('#year').value==String(yearOf(today)+1),'First visit year')
  assert(all('.cell').length===81,'81 squares')
  pass('Empty workspace')
  if(location.search==='?preview') return
  setYear()
  for(const name of ['Healthy habits','Get stronger','Gym']) {
    input('#quick',name)
    click('#guide [type=submit]')
  }
  go('finish')
  add('Read')
  add('Practice English')
  assert(all('.cell.goal').filter(c=>c.textContent.trim()==='Read').length===2,'Synced goals')
  nav('today')
  input('#day',past,'change')
  assert(!all('.task').length,'Auto-scheduled items')
  go('choose')
  for(const row of all('.choice')) if(!row.textContent.includes('Get stronger')) row.querySelector('input').click()
  click('#schedule [type=submit]')
  go('choose')
  assert(all('input[name=items]:checked').length===3,'Choices')
  click('#schedule [type=submit]')
  assert(all('.task').length===3,'Duplicate')
  pass('Plan → 3 tasks, duplicate prevented')
  nav('progress')
  setYear()
  track('Gym','#3478E5')
  track('Read','#8557CD')
  click('.square[data-date="'+past+'"]')
  verify(0,false,false)
  check('Gym');verify(1,true,false)
  check('Read');verify(2,true,true)
  check('Practice English');verify(3,true,true)
  check('Gym');verify(2,false,true)
  pass('All five calendar states')
  go('close')
  await wait(250)
  await load()
  assert(find('#day').value===today,'Today on reload')
  input('#day',past,'change')
  assert(find('.progress-top strong').textContent==='2 of 3 complete','Reload count')
  nav('progress')
  setYear()
  click('.square[data-date="'+past+'"]')
  verify(2,false,true)
  go('close')
  track('Practice English','#E3843C')
  assert(heat()[3]==='#E3843C','Late tracker')
  go('tracker-menu');go('remove');go('confirm-remove')
  assert(heat()[0]==='#78D39D' && heat().length===3,'Removal')
  pass('IndexedDB reload, backfill, removal')
  nav('today')
  input('#day',past,'change')
  check('Gym')
  click('.task-title')
  input('#editTitle','Strength')
  click('#edit [type=submit]')
  assert(find('[aria-label="Strength"][role=checkbox]').ariaChecked==='true','Rename')
  check('Strength');check('Strength');check('Strength')
  await wait(180)
  if(year===yearOf(shift(today,1))) {
    input('#day',shift(today,1),'change')
    go('choose')
    click('.choice input')
    click('#schedule [type=submit]')
    assert(find('.check').disabled,'Future check')
  }
  input('#day',past,'change')
  go('task-menu')
  go('move-down')
  assert(all('.task-title strong')[1].textContent==='Strength','Task order')
  go('task-menu')
  go('move-down')
  pass('Rename & rapid clicks')
  nav('progress')
  go('tracker-menu')
  go('edit-tracker')
  input('#tracker input[name=title]','Reading')
  click('[data-color="#218862"]')
  click('#tracker [type=submit]')
  assert(heat()[1]==='#218862','Recolor history')
  go('tracker-menu');go('tracker-down')
  assert(heat()[2]==='#218862','Tracker order')
  go('tracker-menu');go('hide')
  assert(heat().length===2,'Hide')
  go('manage');click('dialog [data-act=tracker-menu]');go('hide')
  assert(heat().length===3,'Show')
  pass('Task order, tracker edits & visibility')
  nav('today')
  frame.style.width='360px'
  await wait(150)
  function fits() {assert(doc().documentElement.scrollWidth<=360,'Overflow '+doc().documentElement.scrollWidth)}
  fits()
  nav('plan')
  assert(all('.cell').filter(el=>el.offsetWidth).length===9,'Mobile grid')
  fits()
  go('overview')
  assert(all('.cell').filter(el=>el.offsetWidth).length===81,'Overview')
  fits()
  go('back-chart')
  click('.middle .goal.filled')
  assert(find('dialog').offsetHeight>=frame.clientHeight-2,'Full sheet')
  go('close')
  nav('progress')
  fits()
  all('.heat-scroll')[0].scrollLeft=300
  await wait(150)
  const offsets=all('.heat-scroll').map(el=>el.scrollLeft)
  assert(offsets.length===3 && offsets[0]>250 && offsets.every(left=>left===offsets[0]),'Scroll sync '+offsets)
  pass('Scroll positions '+offsets.join(', '))
  go('list')
  assert(all('.date-list').length===3,'Date list')
  pass('360px, full sheet, sync scroll, date list')
  frame.style.width='100%'
  await wait(100)
  nav('plan')
  go('copy');go('confirm-copy')
  assert(find('#year').value==String(year+1),'Copy year')
  click('.middle .goal.filled')
  go('add-date')
  assert(find('[name=start]').value===(yearOf(today)===year+1?today:(year+1)+'-01-01'),'Suggested date')
  click('#schedule [type=submit]')
  nav('today')
  input('#day', (yearOf(today)===year+1?today:(year+1)+'-01-01'),'change')
  if(yearOf(today)===year) assert(find('.check').disabled,'Future check disabled')
  pass('Copy, date suggestion & future checklist')
  nav('plan')
  result.textContent='PASS · '+result.textContent
}
run().catch(error=>{result.textContent+='\nFAIL · '+error.stack})
