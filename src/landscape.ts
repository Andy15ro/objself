import {sequence} from './dates.ts'
import {button,heading} from './ui.ts'

const skies=['Automatic','Clear','Clouds','Rain','Snow']
let manual=0,local:{at:number,condition:number,temp:number,south:boolean}|undefined
export function chooseSky(index:number){
  if(!skies[index])return
  manual=index
  local=undefined
}
export async function localWeather(){
  if(!navigator.geolocation)throw Error('Location unavailable. Choose a scene below.')
  const pos=await new Promise<GeolocationPosition>((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{timeout:8500,maximumAge:600000}))
  const lat=pos.coords.latitude.toFixed(1),lon=pos.coords.longitude.toFixed(1)
  const response=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`,
    {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error('Weather unavailable.')
  const {current}=await response.json()
  const code=current.weather_code
  if(!Number.isInteger(code)||!Number.isFinite(current.temperature_2m))throw Error('Weather unavailable.')
  const condition=code<2?1:code<50?2:(code>=71&&code<=77)||code===85||code===86?4:3
  return {at:Date.now(),temp:Math.round(current.temperature_2m),south:Number(lat)<0,condition}
}
export function setWeather(result:Awaited<ReturnType<typeof localWeather>>){local=result;manual=0}
export function scene(now=new Date()){
  const live=local&&now.valueOf()-local.at<3600000?local:undefined
  const h=now.getHours(),period=h<5||h>=21?'night':h<9?'dawn':h<17?'day':'dusk'
  const season=['winter','spring','summer','autumn'][Math.floor(((now.getMonth()+1+(live?.south?6:0))%12)/3)]
  const sky=skies[live?.condition??(manual||1)]
  const label=live?live.temp+'°C · '+sky:manual?sky:'Weather'
  return {period,season,sky,label,live,key:[period,season,sky,label].join('-')}
}
export function skyPanel(){
  const v=scene()
  return heading('Dashboard landscape')+`<div class="stack"><p>${v.season} · ${v.period} · ${v.live?v.label:'Local time'}</p>
    <p>Use your approximate location once for local weather. Only coordinates rounded to 0.1° go to <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>. Conditions expire after an hour or when you reload.</p>
    ${button('x-weather','Use local weather','sun','','primary')}<p class="form-error" role="alert"></p>
    <h3>Choose a scene without location</h3><div class="st-actions">${skies.map((label,n)=>button('x-sky',label,'',`data-id="${n}" aria-pressed="${!v.live&&manual===n}"`,'outline')).join('')}</div>
    <p>Automatic follows the clock and seasons. Scene overrides last until reload.</p></div>`
}
export function skyBadge(){
  const v=scene()
  return `<div class="p-weather" data-sky="${v.key}">${button('x-landscape',v.label,v.period==='night'?'moon':'sun','','small')}${v.live?'<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>':''}</div>`
}

// All artwork is inline and uses the selected accent. Keep the left side quiet for the checklist.
export function landscape(){
  const {period,season,sky}=scene()
  const night=period==='night',sunY=night?65:period==='day'?60:103
  const cloudy=sky!=='Clear'
  const pines=(n:number,start:number,step:number,y:number,height:number)=>sequence(n).map(k=>{
    const h=(.38+((k*17+3)%23)/34)*height
    const x=start+step*k
    return `<path transform="translate(${x} ${y+9*Math.sin(x/39)}) scale(${h/100})" d="M0 -100L-11 -64L-6 -68L-16 -46L-9 -50L-20 -26L-12 -30L-25 0H25L12 -30L20 -26L9 -50L16 -46L6 -68L11 -64Z"/>`
  }).join('')
  return `<svg class="x-mountains p-${period} p-${season} p-${sky}" viewBox="0 0 760 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="var(--zenith)"/><stop offset="1" stop-color="var(--horizon)"/></linearGradient>
      <linearGradient id="haze"><stop stop-color="var(--deep)"/><stop offset=".75" stop-color="var(--deep)" stop-opacity="0"/></linearGradient>
      <radialGradient id="sunlight"><stop stop-color="#ffeac1" stop-opacity=".87"/><stop offset="1" stop-color="var(--glow)" stop-opacity="0"/></radialGradient>
    </defs>
    <path d="M0 0H760V240H0Z" fill="url(#sky)"/>
    <g opacity="${cloudy?.32:1}"><circle cx="542" cy="${sunY}" r="${night?78:220}" fill="url(#sunlight)" opacity="${night?.42:1}"/>
    ${night?'<path d="M553 39a27 27 0 1 0 14 42a26 26 0 0 1 -14 -42" fill="#eefaff"/>':`<circle cx="542" cy="${sunY}" r="33" fill="#fff3cd"/>`}</g>
    <g fill="#fff" opacity="${night&&!cloudy?.85:0}">${sequence(58).map(n=>`<circle cx="${80+(n*97)%676}" cy="${5+n*37%85}" r="${n%5===0?1.2:.62}"/>`).join('')}</g>
    ${cloudy?'<path class="p-cloud" fill="#dae3f1" opacity=".38" d="M270 50Q298 37 311 43Q349 8 389 34Q437 22 447 52ZM473 71Q492 45 526 57Q573 12 616 43Q674 26 686 65Z"/>':''}
    <path d="M0 155L165 106L200 110L265 82L316 113L368 90L420 123L470 83L497 100L525 116L575 96L601 107L679 68L738 102L760 94V240H0Z" fill="var(--deep)" opacity=".34"/>
    <path d="M0 155L250 115L300 136L376 99L443 132L471 119L519 144L578 114L597 116L655 76L718 103L760 69V240H0Z" fill="var(--deep)" opacity=".57"/>
    <path d="M583 115L655 76L627 105L642 99L609 123Z M338 118L376 99L363 116L371 110L352 126Z" fill="var(--glow)" opacity=".32"/>
    <path d="M0 119Q158 77 310 138T510 168Q567 154 627 142T760 99V240H0Z" fill="var(--deep)" opacity=".84"/>
    <path d="M312 169Q443 189 644 161L633 183L408 231Z" fill="var(--glow)" opacity=".36"/>
    <path d="M483 175h72m-43 7h66m-80 4h35m-47 7h108" stroke="#fff3cd" opacity=".5" stroke-linecap="round"/>
    <g fill="var(--woods)"><path d="M0 137Q258 96 556 219L760 179V240H0Z"/>${pines(29,208,10,171,52)}</g>
    <g fill="#071919" opacity=".76" transform="rotate(-14 672 194)"><path d="M412 199H824V360H412Z"/>${pines(45,458,8,207,48)}${pines(8,658,18,228,123)}</g>
    <path d="M459 54q6 -2 10 4q2 -6 9 -7m-46 17q5 -2 8 3q2 -5 7 -6m36 -29q4 -2 7 3q1 -4 6 -5" fill="none" stroke="var(--deep)" stroke-width="1.7" stroke-linecap="round"/>
    ${sky==='Snow'||sky==='Rain'?`<g class="p-fall">${sequence(112).map(i=>`<path stroke="white" opacity=".64" stroke-linecap="round" stroke-width="${sky==='Snow'?2.8:1}" d="M${i*89%800} ${(i*131)%300-50}${sky==='Snow'?'v.2':'l-4 9'}"/>`).join('')}</g>`:''}
    <path d="M0 0H760V240H0Z" fill="url(#haze)"/>
  </svg>`
}
