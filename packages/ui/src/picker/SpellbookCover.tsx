import {useId} from 'react'
import SpellbookRearArt from './SpellbookRearArt'
import RearSilverPlate from './RearSilverPlate'
import {bindingMaterial, weaveHeight} from './spellbook-binding'

// Landmarks in the closed-book master, measured at 400 px canvas width.
const board = 'M72 34.6 L304 34.3 C329 34.2 342.9 48.9 343.6 76 L345.1 407 C345.4 434 332.5 449 308 450 L72 451 Z'
const inset = 'M80 42.6 L301.8 42.1 Q337.1 42.1 337.8 76.5 L339.3 406 Q339.8 441.7 307 442.1 L80.1 442.5 Z'
const leafBlock = 'M55 66 Q57 57 74 56 L318 48 Q347 49 349 80 L351.9 424 Q353 466 320 471 L64 472 Q42 471 45 455 Z'
const spine = 'M73.5 34.7 Q44 32 40.5 53 Q39.4 59 43.7 68 L43.3 443 Q35.6 455 43.8 467 Q49 477 65 478 L72.4 477 L72.6 471 Q55 471 54.6 461 Q54.4 453.2 73.7 452 Z'
const orbits = [
  'M78.4 238 C77.8 145 152 64 258 42 Q273 38.8 289 37',
  'M105 309 C80 232 104 170 145 131.3 C166 111.9 184 100.4 200 92.2 C222.3 80.5 249.2 73.1 273 72.3 C296 70.8 320.2 74.8 341 83.4',
  'M78 253 C77 318 116 374 174 397 C246 424 307 406 341 366',
  'M208 442.1 C271 433 318 400 340.6 350'
]
const stars = [[137.5,89.5,1],[300.2,154.4,.83],[155.4,359.1,.90]]
const star = 'M0 -22 C.95 -3.9 2.5 -1.8 19.5 0 C3.1 1.1 1.2 3.3 0 22 C-1 4.2 -2.7 1.4 -19.5 0 C-3.1 -.95 -1.1 -3.5 0 -22Z'

// The emblem uses its own enlarged drawing grid for the narrow bevels and whiskers.
const moon = 'M389 103 C347 55 284 36 221 50 C120 66 47 151 45 253 C42 369 130 459 242 463 C326 466 397 432 431 375 C395 413 344 431 289 427 C192 426 122 349 123 252 C124 158 185 83 277 71 C319 65 359 77 389 103Z'
const catBody = 'M292 261 C330 231 372 237 402 259 C441 285 457 327 447 365 C437 402 383 431 321 434 Q265 437 237 416 C218 400 219 376 232 354 Z'
const catHead = 'M141 283 C128 261 118 231 116 209 Q115 206 121 209 C143 218 163 230 179 241 C197 228 223 225 249 231 C263 214 287 194 302 186 Q305 184 306 189 C312 215 310 247 304 267 C317 294 313 321 295 343 Q273 365 245 376 Q224 382 203 372 C180 366 152 353 141 330 Q132 310 141 283Z'
const paw = 'M238 414 C230 406 235 383 253 361 C276 332 324 319 366 331 C339 326 310 335 294 349'
const clasp = 'M346 222.7 C334.8 217.7 318.2 224.4 312.8 238.4 C305.6 257.5 316.2 274.1 334.7 276.2 C341.7 277 348 275 354.6 269.4 L352.3 266.7 C340.6 271.4 328.6 266 326.3 252.1 C323.9 239.3 331.1 226.9 346 223.9Z'
const ridges = [39.1,116.4,373.2,446.1]
const ribbonsOfLight = [[122,102,31,123,34,.35],[261,119,34,128,36,.91],[149,353,27,95,35,.26],[279,361,30,122,35,.55]]
const pageLines = Array.from({length:27},(_,i)=>{
  const t=(i+.3*Math.sin(i*1.74))/26
  const y=451+19.6*t, side=344+7.4*t
  return {d:`M48 ${y-1.6} Q52 ${y+.3} 70 ${y} L314 ${y-1.9}
    C${337+5*t} ${y-2} ${side+1} ${446+13*t} ${side} ${409+18*t} L${side-1.9} ${63+8*t}`,
    width:.22+.18*(.5+.5*Math.sin(i*3.97)), bright:i%5===2||i%7===3}
})

export default function SpellbookCover({rear}: {rear: boolean}) {
  const uid = useId()
  const id = (name: string) => uid + '-' + name
  const refTo = (name: string) => '#' + id(name)
  const paint = (name: string) => 'url(' + refTo(name) + ')'
  const {bindingWeave, bindingCord} = bindingMaterial()
  return (
    <svg viewBox="38 33 321 477" className="spellbook-surface spellbook-cover" data-surface={rear ? 'rear' : 'cover'} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('metal')} data-silver-light="metal" gradientUnits="userSpaceOnUse" x1="58" y1="49" x2="153" y2="157" spreadMethod="reflect">
          <stop stopColor="#665957"/><stop offset=".13" stopColor="#9b8a8e"/><stop offset=".23" stopColor="#faf2ec"/>
          <stop offset=".30" stopColor="#d8d4e8"/><stop offset=".34" stopColor="#988fa7"/><stop offset=".39" stopColor="#625757"/>
          <stop offset=".58" stopColor="#b0a29f"/><stop offset=".74" stopColor="#e0ccd1"/><stop offset=".80" stopColor="#fff9eb"/><stop offset=".91" stopColor="#bab3c1"/><stop offset="1" stopColor="#76696f"/>
        </linearGradient>
        <linearGradient id={id('foil')} data-silver-light="foil" gradientUnits="userSpaceOnUse" x1="55" y1="90" x2="201" y2="188" spreadMethod="reflect">
          <stop stopColor="#ddd4df" stopOpacity="0"/><stop offset=".30" stopColor="#fce5db" stopOpacity=".09"/><stop offset=".47" stopColor="#fcf4ef" stopOpacity=".47"/>
          <stop offset=".57" stopColor="#d9d7e4" stopOpacity=".19"/><stop offset=".79" stopColor="#bab4c4" stopOpacity="0"/><stop offset="1" stopColor="#a59baa" stopOpacity="0"/>
        </linearGradient>
        <linearGradient id={id('stock')} x1="0" y1="1" x2=".82" y2="0">
          <stop stopColor="#aca0ab"/><stop offset=".20" stopColor="#bdb1bc"/><stop offset=".38" stopColor="#b0a3af"/><stop offset=".57" stopColor="#beb1ba"/>
          <stop offset=".72" stopColor="#b4a7b0"/><stop offset=".87" stopColor="#c2b4bc"/><stop offset="1" stopColor="#afa1aa"/>
        </linearGradient>
        <radialGradient id={id('wear')} cx=".49" cy=".40" r=".76"><stop offset=".48" stopColor="#665862" stopOpacity="0"/><stop offset="1" stopColor="#665862" stopOpacity=".30"/></radialGradient>
        <radialGradient id={id('pearl')}><stop stopColor="#f8ebe4"/><stop offset=".46" stopColor="#e6d9d8" stopOpacity=".70"/><stop offset="1" stopColor="#e7dce2" stopOpacity="0"/></radialGradient>
        <filter id={id('polish-cloud')} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".019 .031" numOctaves="3" seed="19"/>
          <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .85 .67 .54 0 -.08"/>
        </filter>
        <mask id={id('polish')} maskUnits="userSpaceOnUse" x="78" y="39" width="265" height="406">
          <rect x="78" y="39" width="265" height="406" filter={paint('polish-cloud')}/>
        </mask>
        <filter id={id('mottling')} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".24 .29" numOctaves="3" seed="21" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .96  1.4 .9 .7 0 -1.36"/>
        </filter>
        <pattern id={id('patina')} width="87" height="91" patternUnits="userSpaceOnUse" viewBox="0 0 87 91">
          <rect width="87" height="91" filter={paint('mottling')}/>
        </pattern>
        <filter id={id('grain-noise')} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="1.15 .85" numOctaves="3" seed="12" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values=".7 .7 .6 0 -.51  .7 .7 .6 0 -.51  .7 .7 .6 0 -.51  0 0 0 0 1"/>
        </filter>
        <pattern id={id('grain')} width="48" height="48" patternUnits="userSpaceOnUse" viewBox="0 0 48 48">
          <rect width="48" height="48" filter={paint('grain-noise')}/>
        </pattern>
        {/* Light the small pits from the same side as the raised tracks. The stationary
             height field stays in book coordinates while the broad foil reflection travels. */}
        <filter id={id('burnished-relief')} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".37 .50" numOctaves="2" seed="7" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.7 0 0 0 -.34"/>
          <feSpecularLighting surfaceScale="1.55" specularConstant=".9" specularExponent="13" lightingColor="#fff5eb">
            <feDistantLight azimuth="223" elevation="47"/>
          </feSpecularLighting>
        </filter>
        <pattern id={id('worked-silver')} width="69" height="73" patternUnits="userSpaceOnUse" viewBox="0 0 69 73">
          <rect width="69" height="73" filter={paint('burnished-relief')}/>
        </pattern>
        {/* Narrow broken contours, bent by a second field, model oblique polishing marks. */}
        <filter id={id('abrasion')} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence baseFrequency=".19 .53" type="fractalNoise" numOctaves="2" seed="26" stitchTiles="stitch" result="scratches"/>
          <feTurbulence baseFrequency=".12 .15" type="fractalNoise" numOctaves="2" seed="3" stitchTiles="stitch"/>
          <feDisplacementMap in="scratches" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
          <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .96  1.35 0 0 0 -.17"/>
          <feComponentTransfer><feFuncA type="table" tableValues="0 0 0 0 0 .2 .85 .04 0 0 .24 0 0"/></feComponentTransfer>
        </filter>
        <pattern id={id('scuffs')} width="77" height="81" patternUnits="userSpaceOnUse" viewBox="0 0 77 81" patternTransform="rotate(-28)">
          <rect width="77" height="81" filter={paint('abrasion')}/>
        </pattern>
        <linearGradient id={id('leather')}><stop stopColor="#181619"/><stop offset=".13" stopColor="#493f44"/><stop offset=".34" stopColor="#60585c"/><stop offset=".62" stopColor="#383237"/><stop offset=".88" stopColor="#242025"/><stop offset="1" stopColor="#100f11"/></linearGradient>
        <pattern id={id('weft')} width="2.7" height="3.1" patternUnits="userSpaceOnUse" patternTransform="skewY(-9)">
          <path d="M.55 -.2v1.6m1.34.18v1.38" stroke="#141316" strokeWidth="1.08" strokeLinecap="round"/>
          <path d="M.87 .15v.94m1.33.62v.86" stroke="#a89b9c" strokeWidth=".72" strokeLinecap="round"/>
          <path d="M.75 .09h.44m.83 1.46h.40" stroke="#c6b8b7" strokeWidth=".32"/>
        </pattern>
        <linearGradient id={id('cloth-ground')}><stop stopColor="#2d272a"/><stop offset=".23" stopColor="#393237"/><stop offset=".44" stopColor="#41393d"/><stop offset=".60" stopColor="#383034"/><stop offset=".82" stopColor="#30292d"/><stop offset="1" stopColor="#292528"/></linearGradient>
        <pattern id={id('cloth')} x="37" width="38" height={weaveHeight} patternUnits="userSpaceOnUse" viewBox={'37 0 38 '+weaveHeight}>
          <path d={bindingWeave.warp} fill="none" stroke="#887879" opacity=".32" strokeWidth=".37"/>
          {bindingWeave.crimps.map((ink) => (<path key={'c'+ink.color} d={ink.d} fill={ink.color}/>))}
          {bindingWeave.crowns.map((ink) => (<path key={ink.color} d={ink.d} fill={ink.color}/>))}
        </pattern>
        <linearGradient id={id('undercut')} x1="40" x2="73" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#221a1c"/><stop offset=".23" stopColor="#76635d"/><stop offset=".39" stopColor="#ead8c5"/><stop offset=".52" stopColor="#9a8581"/><stop offset=".75" stopColor="#ecd9c8"/><stop offset="1" stopColor="#635356"/>
        </linearGradient>
        <clipPath id={id('cord-cut')}><path d={bindingCord.outline}/></clipPath>
        <linearGradient id={id('cord-shade')}><stop stopColor="#201a20" stopOpacity=".5"/><stop offset=".35" stopColor="#201a20" stopOpacity="0"/><stop offset=".69" stopColor="#201a20" stopOpacity="0"/><stop offset="1" stopColor="#1c171b" stopOpacity=".42"/></linearGradient>
        <g id={id('cord')}>
          <path d={bindingCord.under} fill="#181417" stroke="#292125" strokeWidth=".65"/>
          <path d={bindingCord.seams} fill={paint('undercut')} stroke="#655452" strokeWidth=".23"/>
          <g clipPath={paint('cord-cut')}>
            <path d={bindingCord.outline} fill="#51464a"/>
            {bindingCord.volume.map((ink) => (<path key={'v'+ink.color} d={ink.d} fill={ink.color}/>))}
            <g filter={paint('loose-fibers')}>
              {bindingCord.grooves.map((ink) => (<path key={'g'+ink.color} d={ink.d} fill={ink.color} opacity=".81"/>))}
              {bindingCord.fibers.map((ink) => (<path key={'f'+ink.color} d={ink.d} fill={ink.color}/>))}
            </g>
            <path d={bindingCord.crest} fill={paint('worked-silver')} opacity=".19"/>
            <path d={bindingCord.outline} fill={paint('cord-shade')}/>
          </g>
        </g>
        <filter id={id('loose-fibers')} filterUnits="userSpaceOnUse" x="37" y="-9" width="38" height="36" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".44 .69" numOctaves="2" seed="14" result="twist"/>
          <feDisplacementMap in="SourceGraphic" in2="twist" scale="1.3" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
        <linearGradient id={id('edges')} x1="0" y1="1" x2=".82" y2="0"><stop stopColor="#988984"/><stop offset=".18" stopColor="#bbb0ae"/><stop offset=".51" stopColor="#847b80"/><stop offset=".82" stopColor="#b3a6aa"/><stop offset="1" stopColor="#6c6167"/></linearGradient>
        <linearGradient id={id('leaf-shade')} gradientUnits="userSpaceOnUse" x1="0" y1="447" x2="0" y2="473">
          <stop stopColor="#413a41" stopOpacity=".58"/><stop offset=".30" stopColor="#473f44" stopOpacity=".22"/><stop offset=".79" stopColor="#6c6266" stopOpacity=".12"/><stop offset="1" stopColor="#30282c" stopOpacity=".52"/>
        </linearGradient>
        <linearGradient id={id('rail-glint')} gradientUnits="userSpaceOnUse" x1="78" y1="445" x2="342" y2="445">
          <stop stopColor="#f6d8b5"/><stop offset=".085" stopColor="#ccc0db"/><stop offset=".17" stopColor="#938cba"/><stop offset=".28" stopColor="#c9c7ee"/><stop offset=".39" stopColor="#625e7b"/>
          <stop offset=".56" stopColor="#9599c9"/><stop offset=".64" stopColor="#d4e8f9"/><stop offset=".72" stopColor="#978eaa"/><stop offset=".87" stopColor="#b9a8be"/><stop offset=".96" stopColor="#d8c1d9"/><stop offset="1" stopColor="#f9e7d6"/>
        </linearGradient>
        <radialGradient id={id('enamel')} cx=".59" cy=".43" r=".72"><stop stopColor="#302e30"/><stop offset=".55" stopColor="#29282a"/><stop offset=".84" stopColor="#201e20"/><stop offset=".97" stopColor="#141314"/><stop offset="1" stopColor="#373233"/></radialGradient>
        <linearGradient id={id('bezel')} x1=".14" y1="0" x2=".62" y2="1"><stop stopColor="#fff4e8"/><stop offset=".16" stopColor="#9d8d8e"/><stop offset=".35" stopColor="#625655"/><stop offset=".63" stopColor="#d1c4c2"/><stop offset=".81" stopColor="#716361"/><stop offset="1" stopColor="#b7a3a0"/></linearGradient>
        <linearGradient id={id('corner')} x1="0" y1="1" x2="1" y2="0"><stop stopColor="#edd4b6" stopOpacity="0"/><stop offset=".31" stopColor="#e5c49f"/><stop offset=".55" stopColor="#f3e5fa"/><stop offset=".70" stopColor="#b2a4da"/><stop offset=".86" stopColor="#fae7d6"/><stop offset="1" stopColor="#e4d4e6" stopOpacity="0"/></linearGradient>
        <linearGradient id={id('moon')} x1=".14" y1=".05" x2=".77" y2=".97">
          <stop stopColor="#827477"/><stop offset=".11" stopColor="#e4d9d9"/><stop offset=".19" stopColor="#fffbf8"/><stop offset=".30" stopColor="#b9adb0"/>
          <stop offset=".46" stopColor="#88797d"/><stop offset=".61" stopColor="#ac9c9d"/><stop offset=".74" stopColor="#77696d"/><stop offset=".86" stopColor="#51474b"/><stop offset=".96" stopColor="#bcaba6"/><stop offset="1" stopColor="#f0e1dc"/>
        </linearGradient>
        <linearGradient id={id('fur')} x1=".45" y1="0" x2=".66" y2="1">
          <stop stopColor="#8f858b"/><stop offset=".07" stopColor="#413c40"/><stop offset=".22" stopColor="#272528"/><stop offset=".65" stopColor="#272527"/><stop offset=".92" stopColor="#211f20"/><stop offset="1" stopColor="#474142"/>
        </linearGradient>
        <linearGradient id={id('cat-edge')} x1="0" y1=".65" x2=".8" y2=".24"><stop stopColor="#71615f"/><stop offset=".25" stopColor="#eedad3"/><stop offset=".50" stopColor="#9e8b87"/><stop offset=".78" stopColor="#faf0ee"/><stop offset="1" stopColor="#d1bfb7"/></linearGradient>
        <radialGradient id={id('moon-flare')} cx=".23" cy=".25" r=".75"><stop stopColor="#fffbfa" stopOpacity=".83"/><stop offset=".40" stopColor="#c4b3b8" stopOpacity=".07"/><stop offset=".76" stopColor="#403738" stopOpacity=".28"/><stop offset="1" stopColor="#2f282b" stopOpacity=".40"/></radialGradient>
        <filter id={id('soft-bevel')} x="-.25" y="-.35" width="1.5" height="1.7"><feGaussianBlur stdDeviation="4.2"/></filter>
        <filter id={id('cast-shadow')} x="-.15" y="-.15" width="1.3" height="1.3"><feGaussianBlur stdDeviation="2.1"/></filter>
        <linearGradient id={id('trail-fade')} gradientUnits="userSpaceOnUse" x1="0" y1="210" x2="0" y2="309"><stop stopColor="white"/><stop offset="1" stopColor="black"/></linearGradient>
        <mask id={id('trail')}><rect x="78" y="35" width="270" height="280" fill={paint('trail-fade')}/></mask>
        <clipPath id={id('head-cut')}><path d={catHead}/></clipPath>
        <clipPath id={id('body-cut')}><path d={catBody}/></clipPath>
        <clipPath id={id('moon-cut')}><path d={moon}/></clipPath>
        <clipPath id={id('lower-moon')}><rect x="100" y="370" width="345" height="105"/></clipPath>
        <clipPath id={id('face')}><path d={inset}/></clipPath>
        <clipPath id={id('spine-cut')}><path d={spine}/></clipPath>
        <clipPath id={id('page-cut')}><path d={leafBlock}/></clipPath>
        <path id={id('ribbon')} d="M101.3 455 L129.7 454.4 L129.1 509.1 L114.2 496.8 L98.6 509.4 Z"/>
        <path id={id('star')} d={star}/>
        <linearGradient id={id('polished-track')} gradientUnits="userSpaceOnUse" x1="79" y1="0" x2="341" y2="0">
          <stop stopColor="#d1c0b8"/><stop offset=".22" stopColor="#eeded4"/><stop offset=".48" stopColor="#fffcf7"/><stop offset=".72" stopColor="white"/><stop offset="1" stopColor="#dacbc6"/>
        </linearGradient>
      </defs>

      <g transform={rear ? 'translate(397 0) scale(-1 1)' : undefined}>
      {/* The two exterior views share the binding, leaves, bookmark and silver frame. */}
      <path d="M44 60 Q48 43 76 44 L319 43 Q352 46 354.3 85 L356.3 422 Q358 473 324 478 L66 479 Q39 478 40.8 455 Z" fill={paint('leather')} stroke="#262125" strokeWidth="1.4"/>
      <path d="M44 455 Q45 479 66 478.5 L322 477.5 Q356 474 355.5 425 L353.8 85 L349 79 L350.8 427 Q350.9 468 320 471.2 L65 472.4 Q50 471 48 452Z" fill={paint('weft')} opacity=".40"/>
      <path d="M50 456 Q47 473 68 475 L321 474 Q354 471 353.5 427 L351 84" fill="none" stroke="#a29999" strokeWidth="1.3"/>
      <path d={leafBlock} fill={paint('edges')} stroke="#554d52" strokeWidth="1"/>
      <path d="M344 63 Q350 74 349.6 92 L351 423 Q351.8 461 325 467" fill="none" stroke="#d2c6c3" strokeWidth="1"/>
      <g clipPath={paint('page-cut')} fill="none">
        {pageLines.map((line,i) => (<path key={i} d={line.d} stroke={line.bright?'#e0d6d3':'#5e545b'} strokeWidth={line.width}/>))}
        <path d="M43 447H353V474H43Z" fill={paint('leaf-shade')}/>
      </g>
      <use href={refTo('ribbon')} fill="#383338" stroke="#17161a" strokeWidth="1.5"/>
      <use href={refTo('ribbon')} fill={paint('weft')}/>
      <path d="M102.5 456 L100.1 506 M128.7 455.3 L128.4 506.6 L114.3 495.5" fill="none" stroke="#c0afb4" opacity=".59" strokeWidth=".72"/>
      <path d="M101 456 L130.7 455.3" stroke="#241f22" strokeWidth="2.6"/>

      <path d={board} transform="translate(.6 1.7)" fill="#4b4248" stroke="#332c30" strokeWidth="1.8"/>
      <path d={board} fill={paint('metal')} stroke="#6b5d60" strokeWidth="1.1"/>
      <path d="M75.9 36.5 L304.3 36.1 Q341.2 36.2 341.8 76 L343.7 407.5 Q344 448.2 307.8 448.3 L74.7 449" fill="none" stroke="#faf2ec" strokeWidth="1.5"/>
      <path d="M77.6 39.9 L303 39 Q339.8 38.8 340 77 L341.4 406.5 Q341.6 445 307.3 445.1 L78.2 445.7Z" fill="none" stroke="#5f5560" strokeWidth="1.4"/>
      <path d="M281 446.6 L308 446.3 Q340.6 446 342.2 412 M300 37.5 Q336 36.8 340.3 64" fill="none" stroke={paint('corner')} strokeWidth="2.4"/>
      <path d="M75.2 446.8 L306.3 446.4 Q339 446.8 342.4 416.8" fill="none" stroke={paint('rail-glint')} strokeWidth="1.42"/>
      <g clipPath={paint('face')}>
        {rear && (<RearSilverPlate transform="translate(397 0) scale(-1 1)" foil={paint('foil')}/>)}
        {!rear && (<>
        <path d={inset} fill={paint('stock')}/>
        <rect x="77" y="40" width="265" height="405" fill={paint('foil')} opacity=".68"/>
        <g mask={paint('polish')}>
          {ribbonsOfLight.map(([x,y,rx,ry,tilt,a]) => (<ellipse key={x} rx={rx} ry={ry} transform={'translate('+x+' '+y+') rotate('+tilt+')'} fill={paint('pearl')} opacity={a}/>))}
        </g>
        <path d={inset} fill={paint('wear')}/>
        <path d={inset} fill={paint('grain')} opacity=".10"/>
        <path d={inset} fill={paint('patina')} opacity=".13"/>
        <path d={inset} fill={paint('worked-silver')} opacity=".31"/>
        <path d={inset} fill={paint('scuffs')} opacity=".15"/>
        {orbits.map((d,i) => (<g key={d} fill="none" mask={i===1?paint('trail'):undefined}>
          <path d={d} transform="translate(.16 .66)" stroke="#8c7772" strokeWidth={i===1?1.95:1.42}/>
          <path d={d} transform="translate(.09 .22)" stroke="#cfb5a8" strokeWidth={i===1?1.68:1.15}/>
          <path d={d} transform="translate(-.04 -.14)" stroke={paint('polished-track')} strokeWidth={i===1?1.03:.69}/>
          <path d={d} stroke={paint('foil')} strokeWidth=".69"/>
        </g>))}
        {stars.map(([x,y,s]) => (<g key={x} transform={'translate('+x+' '+y+') scale('+s+')'}>
          <use href={refTo('star')} transform="translate(.45 .88)" fill="#6a5e62"/>
          <use href={refTo('star')} fill={paint('bezel')} stroke="#f9ebe0" strokeWidth=".55"/>
          <path d="M0 -20 L2.3 -2.5 L0 0Z M18 0 L2.8 2.1 L0 0Z M0 20 L-2 2.7 L0 0Z M-18 0 L-2.6 -1.8 L0 0Z" fill="#65595b"/>
        </g>))}
        </>)}
      </g>
      <path d={inset} fill="none" stroke="#eae0da" strokeWidth="1"/>

      <path d={spine} fill={paint('cloth-ground')} stroke="#2c262a" strokeWidth="1"/>
      <g clipPath={paint('spine-cut')}>
        <path d={spine} fill={paint('cloth')}/>
        <path d="M43.7 68 L43.4 444 M69.6 39 L69.8 446" fill="none" stroke="#1a161a" strokeWidth="2" opacity=".65"/>
      </g>
      {ridges.map((y) => (<use key={y} href={refTo('cord')} transform={'translate(0 '+y+')'}/>))}
      <path d="M74.2 35 L74.4 450" stroke="#30292e" strokeWidth="1.65"/>
      <path d="M76 37 L76.6 447.5" stroke="#f6e8da" strokeWidth="1.1"/>

      {!rear && (<>
      {/* Glossy black enamel, a cast crescent and fine raised metal along the cat's silhouette. */}
      <circle cx="211.7" cy="245.5" r="83.6" fill="#4b4146" opacity=".58" filter={paint('cast-shadow')}/>
      <g transform="translate(126 155) scale(.3392)">
        <circle cx="252" cy="266" r="249" fill="#443a3c" opacity=".22"/>
        <circle cx="252" cy="263" r="246" fill="#493f41" opacity=".68"/>
        <circle cx="251" cy="256" r="245" fill={paint('bezel')} stroke="#665853" strokeWidth="3.5"/>
        <circle cx="251" cy="254" r="238.9" fill="#473d3e" stroke="#fff3e7" strokeWidth="3.8"/>
        <circle cx="251" cy="254" r="232.4" fill={paint('enamel')} stroke="#181618" strokeWidth="4.6"/>
        <circle cx="251" cy="254" r="229" fill="none" stroke="#b4a29b" strokeWidth="1.9"/>
        <g id={id('cast-moon')}>
        <path d={moon} transform="translate(1.2 5)" fill="#0e0d0f" stroke="#171417" strokeWidth="4"/>
        <path d={moon} fill={paint('moon')} stroke="#796865" strokeWidth="3"/>
        <path d={moon} fill={paint('moon-flare')}/>
        <path d={moon} fill={paint('foil')} opacity=".36"/>
        <g clipPath={paint('moon-cut')} fill="none" filter={paint('soft-bevel')}>
          <path d="M389 105 C317 40 215 40 144 94 C90 134 55 193 48 252" stroke="#fff9fa" strokeWidth="9" opacity=".72"/>
          <path d="M360 80 C273 39 181 92 133 169 C103 217 102 267 130 322" stroke="#7b696b" strokeWidth="9" opacity=".57"/>
          <path d="M148 390 C203 452 335 460 417 394" stroke="#645458" strokeWidth="12" opacity=".63"/>
        </g>
        <path d="M389 103 C347 59 283 38 223 50 C118 66 47 151 46 250 C42 363 127 458 242 461 C328 464 398 430 430 376" fill="none" stroke="#f6ebe6" strokeWidth="2.4"/>
        <path d="M388 102 C351 74 311 62 276 68 C183 79 122 156 120 249 C117 350 194 426 289 428 C348 432 397 408 429 376" fill="none" stroke="#f4e9e1" strokeWidth="3.2"/>
        <path d="M50 254 C48 359 136 450 243 452 C319 454 369 436 408 401 M92 215 C93 252 112 287 145 316 M91 226 C96 266 118 300 154 330 M96 250 Q111 294 158 335" fill="none" stroke="#79696a" strokeWidth="1.6" opacity=".76"/>
        <path d="M94 230 Q102 274 145 313 M99 254 Q111 288 149 320" fill="none" stroke="#f5e6e1" strokeWidth="1.5"/>
        </g>
        <path d={catBody} fill={paint('fur')} stroke={paint('cat-edge')} strokeWidth="3"/>
        <g clipPath={paint('body-cut')}>
          <path d="M294 265 C329 235 370 239 400 260 C429 279 445 303 447 334" fill="none" stroke="#e1d4da" strokeWidth="10" opacity=".58" filter={paint('soft-bevel')}/>
          <path d="M247 413 Q341 462 432 386" fill="none" stroke="#827475" strokeWidth="11" opacity=".68" filter={paint('soft-bevel')}/>
        </g>
        <path d="M304 260 C340 234 377 243 403 263 C438 288 453 327 443 361" fill="none" stroke="#f4e8ed" strokeWidth="1.5"/>
        <path d={catHead} fill={paint('fur')} stroke={paint('cat-edge')} strokeWidth="3.2" strokeLinejoin="round"/>
        <g clipPath={paint('head-cut')}>
          <path d="M118 208 Q149 221 178 243 Q207 223 251 233 Q275 202 304 186" fill="none" stroke="#f4e9eb" strokeWidth="12" opacity=".68" filter={paint('soft-bevel')}/>
          <path d="M118 218 Q119 247 140 285 Q133 310 145 329" fill="none" stroke="#b6a3a3" strokeWidth="10" opacity=".66" filter={paint('soft-bevel')}/>
        </g>
        <path d="M140 279 Q128 246 124 219 Q147 229 165 250 L152 246 L157 253 L147 252 L151 258 L144 258 M268 242 Q278 216 300 194 Q304 221 299 249 L295 237 L287 241 L294 230 L282 237 L289 225 L278 233" fill="#201e20" stroke="#a79997" strokeWidth="1.3"/>
        <path d="M178 241 Q211 221 249 232 M250 231 Q280 199 304 187" fill="none" stroke="#fff1ee" strokeWidth="2.4"/>
        <path d="M166 312 C179 322 193 322 201 323 L209 331 Q204 321 199 320 Q178 319 166 312Z M249 330 Q252 317 265 314 Q279 310 286 299 Q279 316 262 318 Q255 319 249 330Z" fill="#e5d9d3"/>
        <path d="M219 352 Q229 356 240 352 Q237 358 231 360 Q225 360 219 352Z" fill="#d5c7c0"/>
        <g fill="none" strokeLinecap="round">
          <path d="M231 359 Q231 373 216 374 Q207 374 201 369 M231 362 Q235 373 248 370" stroke="#e4d4cb" strokeWidth="2.2"/>
          <path d={paw} fill="none" stroke="#8a777a" opacity=".65" strokeWidth="7" filter={paint('soft-bevel')}/>
          <path d={paw} fill="none" stroke={paint('cat-edge')} strokeWidth="2.5"/>
          <path d="M239 412 Q238 396 248 381 M252 421 Q249 407 260 393 M267 423 Q263 413 274 400" stroke="#aa9690" strokeWidth="1.25"/>
          <path d="M94 344 Q142 334 194 352 M94 358 Q145 344 195 358 M101 374 Q148 353 196 360 M265 343 Q304 319 342 310 M267 348 Q330 319 366 333 M267 350 Q298 344 320 359" stroke="#574d50" strokeWidth="3.8"/>
          <path d="M94 343 Q142 333 194 351 M94 357 Q145 343 195 357 M101 373 Q148 352 196 359 M265 342 Q304 318 342 309 M267 347 Q330 318 366 332 M267 349 Q298 343 320 358" stroke="#e6d9d3" strokeWidth="1.75"/>
        </g>
        <use href={refTo('cast-moon')} clipPath={paint('lower-moon')}/>
      </g>
      <circle cx="211.2" cy="241.5" r="81.8" fill="none" stroke={paint('metal')} opacity=".78" strokeWidth="1.35"/>

      <path d={clasp} transform="translate(-.5 2.1)" fill="#534650" opacity=".61" stroke="#56474b" strokeWidth="1.6"/>
      <rect x="346" y="231.8" width="11.4" height="38.5" rx="2.8" fill={paint('bezel')} stroke="#685a5a" strokeWidth="1.25"/>
      <path d="M347.2 234.5 Q348 232.8 351 233.4 V265.4 L347.2 266.1Z" fill="#e1d4cf"/>
      <path d="M354.6 234.8 V265.8 Q358 266.9 357 272.6 Q355 276.4 351.4 273.1" fill="none" stroke="#514542" strokeWidth="2.2"/>
      <path d={clasp} fill={paint('moon')} stroke="#6a5957" strokeWidth="1.35"/>
      <path d="M345.4 222.7 C332.4 219.1 318.1 226.9 314 241.6 C310.1 255.2 317.7 268.8 330.8 272.1 Q344.5 275.6 353.5 268.7" fill="none" stroke="#fff1e7" strokeWidth="1.35"/>
      <path d="M345.3 223.5 C330.6 226.5 322 239.4 325.2 253 Q330 272.9 350.4 268.6" fill="none" stroke={paint('metal')} strokeWidth="1.15"/>
      </>)}
      </g>
      {rear && (<SpellbookRearArt foil={paint('foil')} bezel={paint('bezel')} patina={paint('worked-silver')}/>)}
    </svg>
  )
}
