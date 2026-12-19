import {useId} from 'react'
import {reliefRest} from '@ui/spellbook-light'

const raisedLeg = 'M82 202 C80 179 76 152 65 137 C55 121 51 115 49 96 L42 53 Q41 47 37 45 C33 44 31 40 29 38 Q25 36 28 32 Q27 28 31 27 Q32 24 36 27 C42 28 47 34 50 43 C56 62 57 84 63 99 Q69 117 87 126 Q98 126 105 110 L115 143 Z'
// The outer curl passes behind the near haunch; the tip points back to the left.
const curl = 'M177 276 C183 306 190 333 207 353 C222 372 239 382 258 382 C276 383 283 374 284 362 C286 349 278 337 268 334 Q256 330 250 340 C250 331 257 327 265 328 C280 329 293 343 292 360 C292 379 279 393 260 395 C238 397 218 386 201 369 C185 353 176 331 168 311Z'
const farLeg = 'M127 238 C141 251 152 271 148 292 C144 316 147 333 156 349 Q163 361 159 377 L152 402 C151 409 149 416 143 418 L126 418 C120 418 120 414 124 411 Q126 408 132 408 C139 402 144 381 143 367 C141 354 128 339 119 325 C106 307 104 286 108 269Z'
const body = 'M93 69 Q92 65 96 64 Q99 63 103 66 C111 66 115 61 123 64 Q132 66 137 71 Q145 65 154 57 Q160 52 162 56 C165 69 156 92 148 101 C140 117 136 134 140 148 C143 162 151 174 152 193 C153 211 157 222 168 234 C181 248 187 259 188 279 C189 297 187 310 180 326 C174 340 170 351 176 361 Q180 365 176 372 L169 407 Q168 416 163 418 Q158 421 147 419 Q141 418 144 413 Q147 409 153 409 Q156 404 158 385 C161 367 155 353 145 341 C133 328 122 314 117 295 C114 284 114 272 110 259 C106 245 97 234 91 221 Q79 196 78 165 C77 149 81 135 91 127 C100 118 107 104 103 92 C101 84 94 83 92 77 Q89 74 93 69Z'
const forepaw = 'M101 149 C99 164 92 177 83 188 C76 198 65 207 64 217 Q60 228 66 235 Q70 240 74 234 Q79 235 79 227 L79 219 Q84 211 100 203 C112 196 120 192 124 181 Q127 171 120 160Z'

const contours = {curl, farLeg, raisedLeg, body, forepaw}
// These are broad strokes of the die. Each grey value describes height above
// the book in the detail grid, independent of the colour of the finished silver.
const volumes = [
  [113,74,22,12,14,.92], [121,89,23,20,-21,.62], [117,113,12,31,19,.57],
  [111,148,29,36,26,.77], [128,181,23,39,-17,.63], [116,209,27,51,-25,.68],
  [144,251,30,53,-23,.89], [154,286,28,40,-13,.69], [153,319,15,35,-29,.64],
  [165,354,8,25,-18,.57], [166,383,5,26,10,.64], [158,413,13,5,-8,.84]
]
const imprint = 'M116 117 Q116 130 104 140 M113 129 Q109 139 100 146 M110 195 Q110 207 117 214 M118 214 Q125 228 135 234 M146 218 Q151 230 162 237 M120 261 Q122 276 134 289 M126 270 Q130 283 140 291 M139 301 Q145 316 155 323'
const toeCuts = 'M29 33 Q30 30 33 31 M33 38 Q34 34 37 34 M38 42 Q39 38 42 38 M66 224 Q65 231 70 234 M71 224 Q70 229 74 232 M126 416 Q126 411 132 410 M133 416 Q134 411 139 411 M148 418 Q149 413 154 412 M154 418 Q155 413 161 412'

export default function SilverCatRelief({transform}: {transform: string}) {
  const uid = useId()
  const id = (name: string) => uid + '-' + name
  const paint = (name: string) => 'url(#' + id(name) + ')'
  return (
    <g transform={transform} data-silver-cat="">
      <defs>
        {Object.entries(contours).map(([name, d]) => (<path id={id(name)} key={name} d={d}/>))}
        <g id={id('outline')}>{Object.entries(contours).map(([name]) => (<use key={name} href={'#'+id(name)}/>))}</g>
        <clipPath id={id('outline-cut')}>{Object.entries(contours).map(([name, d]) => (<path key={name} d={d}/>))}</clipPath>
        <clipPath id={id('body-cut')}><path d={body}/></clipPath>
        <radialGradient id={id('dome')}>
          <stop stopColor="white" stopOpacity=".94"/><stop offset=".36" stopColor="white" stopOpacity=".83"/>
          <stop offset=".65" stopColor="white" stopOpacity=".53"/><stop offset=".86" stopColor="white" stopOpacity=".19"/>
          <stop offset="1" stopColor="white" stopOpacity="0"/>
        </radialGradient>
        <radialGradient id={id('foot-shadow')}><stop stopColor="#3d363a" stopOpacity=".66"/><stop offset="1" stopColor="#534d51" stopOpacity="0"/></radialGradient>
        <filter id={id('contact')} x="-15%" y="-12%" width="140%" height="132%">
          <feGaussianBlur stdDeviation="2.7"/><feOffset data-relief-shadow="" dx={reliefRest.dx} dy={reliefRest.dy}/>
        </filter>
        <filter id={id('round')} x="-16%" y="-16%" width="132%" height="132%"><feGaussianBlur stdDeviation="3.8"/></filter>
        <filter id={id('silver')} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="21" y="19" width="279" height="409" colorInterpolationFilters="sRGB">
          {/* Recover the relief from the vector die, roll its edges, then light the slopes.
               The final clip confines the metal to its original sharp silhouette. */}
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"/>
          <feGaussianBlur stdDeviation="1.8" result="form"/>
          {/* The fine tool marks perturb the slopes themselves, so they are visible
               only as the silver catches the light. No sampled image participates. */}
          <feTurbulence type="fractalNoise" baseFrequency=".14 .09" numOctaves="2" seed="17"/>
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"/>
          <feComposite in2="form" operator="arithmetic" k2=".022" k3=".978" result="height"/>
          <feDiffuseLighting in="height" surfaceScale="17" diffuseConstant="1" lightingColor="white" result="slope">
            <feDistantLight data-relief-light="key" azimuth={reliefRest.azimuth} elevation={reliefRest.elevation}/>
          </feDiffuseLighting>
          <feComponentTransfer in="slope" result="silver">
            <feFuncR type="table" tableValues=".31 .33 .35 .38 .41 .45 .51 .57 .64 .72 .80"/>
            <feFuncG type="table" tableValues=".285 .31 .33 .36 .39 .43 .49 .55 .62 .70 .79"/>
            <feFuncB type="table" tableValues=".29 .315 .335 .365 .395 .435 .495 .555 .625 .705 .79"/>
          </feComponentTransfer>
          <feSpecularLighting in="height" surfaceScale="17" specularConstant=".43" specularExponent="17" lightingColor="#fff8ee" result="polished">
            <feDistantLight data-relief-light="key" azimuth={reliefRest.azimuth} elevation={reliefRest.elevation}/>
          </feSpecularLighting>
          <feSpecularLighting in="height" surfaceScale="17" specularConstant=".29" specularExponent="12" lightingColor="#d8d9df" result="bounce">
            <feDistantLight data-relief-light="fill" azimuth={reliefRest.fillAzimuth} elevation="26"/>
          </feSpecularLighting>
          <feComposite in="silver" in2="polished" operator="arithmetic" k2="1" k3=".74" result="lit"/>
          <feComposite in="lit" in2="bounce" operator="arithmetic" k2="1" k3=".60"/>
        </filter>
      </defs>
      <ellipse cx="168" cy="417.5" rx="54" ry="5.6" fill={paint('foot-shadow')}/>
      <use href={'#'+id('outline')} fill="#393239" opacity=".68" filter={paint('contact')}/>
      <g clipPath={paint('outline-cut')}>
        <g filter={paint('silver')}>
          <rect x="21" y="19" width="279" height="409" fill="black"/>
          <use href={'#'+id('curl')} fill="#424242"/>
          <path d="M177 298 C190 349 224 389 257 388 C281 389 292 374 288 355 C284 335 261 322 251 339" fill="none" stroke="#b4b4b4" strokeWidth="5.7" strokeLinecap="round" filter={paint('round')}/>
          <use href={'#'+id('farLeg')} fill="#4b4b4b"/>
          <path d="M118 265 Q108 297 132 334 Q155 363 149 384 L143 406 Q138 414 129 414" fill="none" stroke="#bcbcbc" strokeWidth="8" strokeLinecap="round" filter={paint('round')}/>
          <use href={'#'+id('raisedLeg')} fill="#616161"/>
          <path d="M34 31 C48 35 47 56 53 80 Q57 119 83 134 L86 155" fill="none" stroke="#d0d0d0" strokeWidth="8" strokeLinecap="round" filter={paint('round')}/>
          <path d="M30 31 Q33 28 35 32 M34 36 Q37 32 39 36 M39 40 Q42 37 43 40" fill="none" stroke="#bcbcbc" strokeWidth="2.4"/>
          <use href={'#'+id('body')} fill="#535353"/>
          <g clipPath={paint('body-cut')}>
            <g filter={paint('round')}>{volumes.map(([x,y,rx,ry,tilt,a]) => (<ellipse key={y} rx={rx} ry={ry} transform={'translate('+x+' '+y+') rotate('+tilt+')'} fill={paint('dome')} opacity={a}/>))}</g>
            <path d="M140 77 Q150 67 159 58 Q157 73 149 84 Q144 90 140 83Z" fill="#292929" stroke="#acacac" strokeWidth="2.7"/>
            <path d="M95 68 Q100 68 102 72 M108 69 Q116 65 122 72 M147 414 Q150 408 155 411 M153 417 Q157 410 161 413" fill="none" stroke="#e4e4e4" strokeWidth="2.5" strokeLinecap="round"/>
            <path d={imprint} fill="none" stroke="#383838" strokeWidth="1.1" opacity=".07"/>
          </g>
          {/* The near foreleg merges at the shoulder. Its underside crosses the belly. */}
          <path d="M120 168 C119 187 105 194 86 208 Q76 215 75 227 Q73 234 68 232" fill="none" stroke="#484848" strokeWidth="9" strokeLinecap="round" filter={paint('round')}/>
          <path d="M112 163 Q109 180 88 198 Q71 212 69 228" fill="none" stroke="#cecece" strokeWidth="11" strokeLinecap="round" filter={paint('round')}/>
          <path d="M68 225 L69 230 M73 224 L74 230 M126 415 Q128 411 131 412 M133 416 Q135 411 138 412" fill="none" stroke="#b4b4b4" strokeWidth="2.2"/>
        </g>
        <path d="M93 69 Q94 66 98 67 L97 71 Q94 73 93 70Z M111 71 Q116 66 121 72 Q120 76 116 75Z" fill="#534d50"/>
        <ellipse cx="115.8" cy="70.8" rx="1.45" ry=".82" fill="#eee7e1"/>
        <path d="M94 74 Q96 80 101 79 Q103 84 109 85" fill="none" stroke="#665f62" strokeWidth=".95"/>
        <g fill="none" strokeLinecap="round">
          <path d={toeCuts} transform="translate(-.55 -.9)" stroke="#ede2d5" strokeWidth="1.45" opacity=".78"/>
          <path d={toeCuts} stroke="#514b4d" strokeWidth="1.25" opacity=".73"/>
          <path d="M29 29 Q33 25 38 30 M136 73 Q147 63 158 56 M97 79 Q101 84 105 84 M156 407 Q152 410 149 410" stroke="#f4e8da" strokeWidth="1.25" opacity=".73"/>
        </g>
      </g>
      <path d="M95 72 Q85 60 74 55 M96 70 Q88 53 79 45 M100 69 Q95 52 91 45 M95 73 Q85 66 73 67" fill="none" stroke="#eaddd4" strokeWidth="1.2" strokeLinecap="round"/>
    </g>
  )
}
