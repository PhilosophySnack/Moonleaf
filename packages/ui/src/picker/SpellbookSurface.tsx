import {memo, useId} from 'react'
import CatCardBack from './CatCardBack'
import SpellbookCover from './SpellbookCover'

export interface SpellbookSurfaceProps {
  surface: 'cover' | 'rear' | 'page' | 'pearl' | 'graphite'
  leftPage?: boolean
  singleSheet?: boolean
}
const pageShape = 'M0 13 Q8 7 24 6 L178 1 Q194 1 195 16 L195 250 Q195 264 181 264 L28 268 Q11 269 0 276 Z'
const pageOrbits = 'M-4 211 C53 101 134 44 199 32 M-4 248 C110 232 177 163 195 107 M-3 164 C51 115 120 121 169 177'
const star = 'M0 -8 C.5 -1.7 1.4 -.7 7 0 C1.4 .65 .5 1.9 0 8 C-.5 1.9 -1.5 .65 -7 0 C-1.5 -.7 -.5 -1.7 0 -8Z'
const stars = [[168,24,.88],[139,141,.55],[171,244,.8],[63,211,.38]]

// A small, deterministic etched grain, drawn once and tiled by each SVG.
const grain = Array.from({length:72},(_,i)=>{
  const x=(i*19+i*i*7)%97/3, y=(i*43+i*i*3)%101/3
  return 'M'+x.toFixed(2)+' '+y.toFixed(2)+'l'+(.18+i%4*.16)+' -.18'
}).join(' ')

function SpellbookSurface({surface, leftPage, singleSheet}: SpellbookSurfaceProps) {
  const uid = useId()
  const id = (name: string) => uid + '-' + name
  const paint = (name: string) => 'url(#' + id(name) + ')'
  const link = (name: string) => '#' + id(name)
  if (surface === 'cover' || surface === 'rear') return <SpellbookCover key={surface} rear={surface === 'rear'} />
  if (surface !== 'page') return <CatCardBack surface={surface} />
  return (
    <svg viewBox="0 0 200 280" preserveAspectRatio="none" className="spellbook-surface" data-surface={surface} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('metal')} data-silver-light="metal" gradientUnits="userSpaceOnUse" x1="16" y1="24" x2="165" y2="115" spreadMethod="reflect">
          <stop stopColor="#686778"/><stop offset=".15" stopColor="#c2c0ca"/><stop offset=".29" stopColor="#fffcf6"/>
          <stop offset=".37" stopColor="#b5acb9"/><stop offset=".47" stopColor="#747581"/><stop offset=".64" stopColor="#e5e6ee"/>
          <stop offset=".7" stopColor="white"/><stop offset=".81" stopColor="#a5a4b3"/><stop offset="1" stopColor="#656572"/>
        </linearGradient>
        <linearGradient id={id('stock')} x1="0" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#f1ecea"/>
          <stop offset=".28" stopColor="#e5dfe0"/>
          <stop offset=".61" stopColor="#eeeae9"/>
          <stop offset="1" stopColor="#d6d1d4"/>
        </linearGradient>
        <linearGradient id={id('lustre')} data-silver-light="foil" gradientUnits="userSpaceOnUse" x1="8" y1="85" x2="151" y2="146" spreadMethod="reflect">
          <stop stopColor="#b2afc8" stopOpacity="0"/><stop offset=".28" stopColor="#c9bfdc" stopOpacity=".25"/>
          <stop offset=".48" stopColor="#fff7e4" stopOpacity=".38"/><stop offset=".62" stopColor="#eff6fa" stopOpacity=".14"/><stop offset="1" stopColor="#8c8d9f" stopOpacity="0"/>
        </linearGradient>
        <linearGradient id={id('gutter')}><stop stopColor="#635d69" stopOpacity=".63"/><stop offset=".18" stopColor="#fffcf7" stopOpacity=".33"/><stop offset=".59" stopColor="#a59ba8" stopOpacity=".16"/><stop offset="1" stopColor="#aaa1ac" stopOpacity="0"/></linearGradient>
        <pattern id={id('grain')} width="33" height="34" patternUnits="userSpaceOnUse">
          <path d={grain} stroke="#433d50" strokeWidth=".53" opacity=".27"/>
          <path d={grain} transform="translate(2.3 1.4)" stroke="white" strokeWidth=".75" opacity=".68"/>
        </pattern>
        <pattern id={id('weave')} width="2.1" height="3" patternUnits="userSpaceOnUse">
          <path d="M.55 0v1.65m1 0v1.4" stroke="#beb3bd" strokeWidth=".55" opacity=".58"/>
          <path d="M0 2h1.25m.4-1.6h.45" stroke="#090a10" strokeWidth=".65"/>
        </pattern>
        <path id={id('star')} d={star}/>
        <g id={id('engraving')}>
          <path d={pageOrbits} fill="none" stroke="currentColor" strokeWidth=".62"/>
          {stars.map(([x,y,s],i) => (<use key={i} href={link('star')} transform={'translate('+x+' '+y+') scale('+s+')'} fill="currentColor"/>))}
        </g>
        <clipPath id={id('face')}>
          <path d={pageShape}/>
        </clipPath>
      </defs>

      <g transform={leftPage?'translate(200 0) scale(-1 1)':undefined}>
        {!leftPage && !singleSheet && (<g>
          <path d="M13 266l12-.5-.4 21-6.3-5-6.7 5.9Z" fill="#373640"/>
          <path d="M13 266l12-.5-.4 21-6.3-5-6.7 5.9Z" fill={paint('weave')}/>
          <path d="M194 122q4-2 6-1v16l-6 1Z" fill={paint('metal')} stroke="#6a626e" strokeWidth=".7"/>
          <path d="M200 134c11 7 22-5 11-16 14 8 7 28-9 19Z" fill={paint('metal')} stroke="#807582" strokeWidth=".7"/>
        </g>)}
        {!singleSheet && (<g>
          <path d={pageShape} transform="translate(0 4)" fill="#413e48" stroke="#514b56" strokeWidth="1.8"/>
          {[1, 2, 3, 4, 5].map((n) => (<path key={n} d={pageShape} transform={'translate(0 '+(3.6-n*.77)+')'} fill="#d7cfd2" stroke="#9c959f" strokeWidth=".65"/>))}
        </g>)}
        <g clipPath={paint('face')}>
          <path d={pageShape} fill={paint('stock')}/><path d={pageShape} fill={paint('lustre')} opacity=".39"/>
          <rect width="200" height="280" fill={paint('grain')} opacity=".43"/>
          <use href={link('engraving')} color="#fffaf7" transform="translate(.25 .85)" opacity=".9"/>
          <use href={link('engraving')} color="#a398a5" opacity=".65"/>
          <path d="M5 14 Q15 11 27 11 L177 6 Q189 6 189 18 V249 Q189 258 178 259 L29 262 Q14 263 5 268" fill="none" stroke="#bdb4bf" strokeWidth=".65"/>
          <rect width="31" height="280" fill={paint('gutter')}/>
        </g>
      </g>

    </svg>
  )
}

export default memo(SpellbookSurface)
