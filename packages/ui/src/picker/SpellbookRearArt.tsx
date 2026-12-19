import {useId} from 'react'
import SilverCatRelief from './SilverCatRelief'
import {trailBands} from './spellbook-star-trail'

// The art is registered to the chased plate. The little sculpture has a separate
// detail grid so that the eye, toes and bevels stay legible when inspected close up.
const plateSpace = 'translate(38 28) scale(.312 .321)'
const starPosition = 'translate(578 696.4)'
const upperStar = 'M-36.5 0 C-18.4 -.94 -7.9 -2.0 -4.8 -6.0 C-1.9 -10.1 -1.03 -24.6 0 -38.5 C1.15 -23.2 1.8 -10.8 4.8 -6.2 C8.0 -2.0 18.5 -1.05 36 0'
const lowerStar = 'C18.2 1.05 8.1 2.15 4.8 6.5 C2.15 10.5 .95 25.0 0 38.1 C-1.05 24.0 -2.1 10.6 -4.8 6.35 C-8.4 1.95 -18.6 .93 -36.5 0Z'
const star = upperStar+' '+lowerStar
const specks = [[120.5,174.3,1.65,1.9],[133.9,193.2,1.55,2.35],[147.1,212.2,1.65,2.6],[162.4,234.5,1.9,2.65],[178.8,259.4,1.9,3.1]]
const claspPlate = 'M38 616 L69 615 Q83 615 85 632 L86 726 Q86 743 72 745 L39 745Z'

export default function SpellbookRearArt({foil, bezel, patina}: {foil: string, bezel: string, patina: string}) {
  const uid = useId()
  const id = (name: string) => uid + '-' + name
  const link = (name: string) => '#' + id(name)
  const paint = (name: string) => 'url(' + link(name) + ')'
  return (
    <g>
      <defs>
        <radialGradient id={id('convex')} cx=".31" cy=".24" r=".79"><stop stopColor="#fff8ed"/><stop offset=".23" stopColor="#dfd2c5"/><stop offset=".63" stopColor="#a59790"/><stop offset=".91" stopColor="#665b5a"/><stop offset="1" stopColor="#786861"/></radialGradient>
        <linearGradient id={id('barrel')}><stop stopColor="#615553"/><stop offset=".12" stopColor="#bbaaa1"/><stop offset=".27" stopColor="#f8eedf"/><stop offset=".51" stopColor="#c8b9af"/><stop offset=".79" stopColor="#a4938e"/><stop offset="1" stopColor="#655956"/></linearGradient>
        <clipPath id={id('inlay-cut')} transform={plateSpace}><path d={trailBands[0].path}/><path d={star} transform={starPosition}/></clipPath>
        <filter id={id('star-shadow')} x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="2.1"/></filter>
        <filter id={id('track-shadow')} x="-7%" y="-6%" width="114%" height="112%"><feGaussianBlur stdDeviation=".95"/></filter>
        <radialGradient id={id('tip-fade')} gradientUnits="userSpaceOnUse" cx="-2" cy="-3" r="40" gradientTransform="scale(1 1.065)">
          <stop offset=".70" stopColor="white"/><stop offset=".89" stopColor="#bcbcbc"/><stop offset="1" stopColor="#151515"/>
        </radialGradient>
        <mask id={id('taper')} maskUnits="userSpaceOnUse" x="-43" y="-44" width="86" height="92">
          <rect x="-43" y="-44" width="86" height="92" fill={paint('tip-fade')}/>
        </mask>
        <linearGradient id={id('crown')} gradientUnits="userSpaceOnUse" x1="-3" y1="-36" x2="0" y2="0">
          <stop stopColor="#c8b7ad"/><stop offset=".40" stopColor="#ded0c6"/><stop offset=".78" stopColor="#e8d9cf"/>
          <stop offset=".93" stopColor="#fff4ec"/><stop offset="1" stopColor="#fffcf7"/>
        </linearGradient>
        <linearGradient id={id('lower-facet')} gradientUnits="userSpaceOnUse" x1="-1" y1="0" x2="-2.5" y2="17">
          <stop stopColor="#89786f"/><stop offset=".20" stopColor="#a29186"/><stop offset=".53" stopColor="#b9a99e"/><stop offset="1" stopColor="#c7b8ac"/>
        </linearGradient>
        <linearGradient id={id('vertical-ridge')} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="38">
          <stop stopColor="#fffaf3"/><stop offset=".17" stopColor="#e9dfd5"/><stop offset=".61" stopColor="#ccbab0"/><stop offset="1" stopColor="#b9a9a0"/>
        </linearGradient>
        <radialGradient id={id('star-glint')} data-silver-light="star-glint" gradientUnits="userSpaceOnUse" cx="-3" cy="-4" r="18">
          <stop stopColor="#fffdf7" stopOpacity=".87"/><stop offset=".52" stopColor="#fff9f1" stopOpacity=".35"/><stop offset="1" stopColor="#fff6ec" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <g transform={plateSpace}>
        {specks.map(([x,y,rx,ry]) => (<g key={x} transform={'translate('+x+' '+y+') rotate(-32)'}>
          <ellipse cy="1.05" rx={rx+.35} ry={ry+.35} fill="#766761" opacity=".59"/>
          <ellipse rx={rx} ry={ry} fill={paint('convex')}/><ellipse cx="-.20" cy="-.65" rx={rx*.68} ry={ry*.45} fill="#fbf0e5"/>
        </g>))}
        <g data-silver-trail="">
          <path d={trailBands[0].path} transform="translate(.35 2.25)" fill="#4f423e" opacity=".74" filter={paint('track-shadow')}/>
          {trailBands.map((band) => (<path key={band.fill} d={band.path} fill={band.fill}/>))}
        </g>
        <g transform={starPosition} mask={paint('taper')} data-silver-star="">
          <path d={star} transform="translate(.6 2.35)" fill="#473a38" stroke="#504441" strokeWidth="2.6" opacity=".76" filter={paint('star-shadow')}/>
          <path d={star} transform="translate(.25 .95)" fill="#665650" stroke="#81716c" strokeWidth=".65"/>
          <path d={star} fill={paint('lower-facet')}/>
          <path d={'M36 0 '+lowerStar.slice(0,-1)} transform="translate(.15 1.2)" fill="none" stroke="#574946" strokeWidth=".9" opacity=".86"/>
          <path d={upperStar+'Z'} fill={paint('crown')}/>
          <path d="M0 -37.7 C-.6 -20.1 -2 -9.2 -4.1 -5.2 C-6.3 -2 -17 -.85 -35 -.05 Q-8 .1 -.3 -1.2 Q.9 -8.0 0 -37.7Z" fill="#fff5ea" opacity=".65"/>
          <path d="M35.6 0 C17.5 1.0 7.7 1.7 4.6 6.0 C2.3 10 1.1 22.6 0 37.4 C.3 19.6 .1 5 .2 1.1 Q8 .05 35.6 0Z" fill="#736158"/>
          <path d={upperStar+'Z'} fill={paint('star-glint')}/>
          <path d="M-35 -.2 Q-12 -.9 -2 -1.35 Q1 -1.8 6 -1.1 L35.2 -.12 Q10 .20 2 .35 L-.5 .75 Q-12 .12 -35 -.2Z" fill="#fffaf4"/>
          <path d="M-2.3 -.75 Q-1.0 1.0 -1.65 6.2 Q-1.45 15 -.1 36.7 Q1.55 15.5 .61 6.05 Q.56 1.3 1.9 -.78Z" fill={paint('vertical-ridge')}/>
        </g>
        <SilverCatRelief transform="translate(566 719)"/>
        <g>
          <path d={claspPlate} transform="translate(2 4)" fill="#594c49" opacity=".75"/>
          <path d={claspPlate} fill={bezel} stroke="#e8d9cf" strokeWidth="2.7"/>
          <path d="M40 620 H68 Q80 620 81 633 L82 723 Q82 739 69 740 H40Z" fill="#a89b96"/>
          <path d="M42 619 V740 M69 619 Q81 620 81 633" stroke="#f3e8de" opacity=".66" strokeWidth="1.2" fill="none"/>
          <path d="M13 636 Q16 625 37 626 L46 630 V735 Q34 729 20 736 L13 746Z" fill={paint('barrel')} stroke="#786a67" strokeWidth="1.8"/>
          <path d="M15 739 Q23 727 43 733 L44 740 Q23 736 18 752Z" fill="#574b49" stroke="#ac9d95" strokeWidth="1.4"/>
          {[641,716].map((y) => (<g key={y}><circle cx="66.5" cy={y+1.2} r="11.8" fill="#655955"/><circle cx="65.7" cy={y-1} r="10.6" fill={paint('convex')} stroke="#cebfb4" strokeWidth="1.2"/></g>))}
        </g>
      </g>
      <g clipPath={paint('inlay-cut')}>
        <rect x="68" y="71" width="249" height="326" fill={patina} opacity=".085"/>
        <rect x="68" y="71" width="249" height="326" fill={foil} opacity=".34"/>
      </g>
    </g>
  )
}
