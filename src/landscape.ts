import {sequence} from './dates.ts'

// All artwork is inline and uses the selected accent. Keep the left side quiet for the checklist.
export function landscape(){
  const pines=(n:number,start:number,step:number,y:number,height:number)=>sequence(n).map(k=>{
    const h=(.38+((k*17+3)%23)/34)*height
    const x=start+step*k
    return `<path transform="translate(${x} ${y+9*Math.sin(x/39)}) scale(${h/100})" d="M0 -100L-11 -64L-6 -68L-16 -46L-9 -50L-20 -26L-12 -30L-25 0H25L12 -30L20 -26L9 -50L16 -46L6 -68L11 -64Z"/>`
  }).join('')
  return `<svg class="x-mountains" viewBox="0 0 760 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="var(--deep)"/><stop offset="1" stop-color="var(--glow)" stop-opacity=".85"/></linearGradient>
      <linearGradient id="haze"><stop stop-color="var(--deep)"/><stop offset=".75" stop-color="var(--deep)" stop-opacity="0"/></linearGradient>
      <radialGradient id="sunlight"><stop stop-color="#ffeac1" stop-opacity=".87"/><stop offset="1" stop-color="var(--glow)" stop-opacity="0"/></radialGradient>
    </defs>
    <path d="M0 0H760V240H0Z" fill="url(#sky)"/>
    <circle cx="542" cy="94" r="220" fill="url(#sunlight)"/>
    <circle cx="542" cy="94" r="41" fill="#fff3cd"/>
    <g fill="#fff" opacity=".65">${sequence(32).map(n=>`<circle cx="${80+(n*97)%676}" cy="${5+n*37%85}" r="${n%5===0?1.2:.62}"/>`).join('')}</g>
    <path d="M0 155L165 106L200 110L265 82L316 113L368 90L420 123L470 83L497 100L525 116L575 96L601 107L679 68L738 102L760 94V240H0Z" fill="var(--deep)" opacity=".34"/>
    <path d="M0 155L250 115L300 136L376 99L443 132L471 119L519 144L578 114L597 116L655 76L718 103L760 69V240H0Z" fill="var(--deep)" opacity=".57"/>
    <path d="M583 115L655 76L627 105L642 99L609 123Z M338 118L376 99L363 116L371 110L352 126Z" fill="var(--glow)" opacity=".32"/>
    <path d="M0 119Q158 77 310 138T510 168Q567 154 627 142T760 99V240H0Z" fill="var(--deep)" opacity=".84"/>
    <path d="M312 169Q443 189 644 161L633 183L408 231Z" fill="var(--glow)" opacity=".36"/>
    <path d="M483 175h72m-43 7h66m-80 4h35m-47 7h108" stroke="#fff3cd" opacity=".5" stroke-linecap="round"/>
    <g fill="var(--deep)"><path d="M0 137Q258 96 556 219L760 179V240H0Z"/>${pines(29,208,10,171,52)}</g>
    <g fill="#071919" opacity=".76" transform="rotate(-14 672 194)"><path d="M412 199H824V360H412Z"/>${pines(45,458,8,207,48)}${pines(8,658,18,228,123)}</g>
    <path d="M459 54q6 -2 10 4q2 -6 9 -7m-46 17q5 -2 8 3q2 -5 7 -6m36 -29q4 -2 7 3q1 -4 6 -5" fill="none" stroke="var(--deep)" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M0 0H760V240H0Z" fill="url(#haze)"/>
  </svg>`
}
