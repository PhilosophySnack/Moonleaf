import {useId} from 'react'

// A repeatable small field of shallow tool marks. Wrap the intersecting cuts
// at the tile boundary so the surface has no visible border when enlarged.
function scratchField() {
  const width=209, height=193, cuts=['','','']
  let seed=21431
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  for (let i=0;i<910;i++) {
    const x=random()*width,y=random()*height
    const length=3+random()**2*20
    const angle=.32+1.45*Math.sin(x*.053+y*.025)+1.1*Math.cos(y*.057)+(random()-.5)*2.75
    const dx=length*Math.cos(angle),dy=length*Math.sin(angle)
    const bend=(random()-.44)*.88,tone=i%3
    const curve='q'+(dx*.45-dy*bend).toFixed(1)+' '+(dy*.45+dx*bend).toFixed(1)+' '+dx.toFixed(1)+' '+dy.toFixed(1)
    for (const ox of [0,-width,width]) for (const oy of [0,-height,height]) {
      const a=x+ox,b=y+oy
      if(a< -23||a>width+23||b< -23||b>height+23)continue
      cuts[tone]+='M'+a.toFixed(1)+' '+b.toFixed(1)+curve
    }
  }
  return cuts
}
let field: string[] | undefined
// Centres and falloff of the polished areas in the rear-cover drawing grid.
const polish=[
  [500,590,114,887,40,.24], [660,386,135,555,38,.22], [745,270,78,278,36,.65],
  [596,507,83,250,39,.41], [327,792,116,286,53,.46],
  [171,918,93,216,51,.28], [611,1212,75,180,48,.46]
]

export default function RearSilverPlate({foil, transform}: {foil: string, transform: string}) {
  const uid=useId()
  const id= (name: string) =>uid+'-'+name
  const paint= (name: string) =>'url(#'+id(name)+')'
  const cuts=field??=scratchField()
  return (
    <g transform={transform} data-rear-silver="">
      <defs>
        <filter id={id('metal-stock')} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".009 .013" numOctaves="4" seed="29"/>
          <feColorMatrix values=".22 .11 .05 0 .480  .22 .11 .05 0 .447  .22 .11 .05 0 .469  0 0 0 0 1"/>
        </filter>
        <radialGradient id={id('polish')}>
          <stop stopColor="#fff5ef"/><stop offset=".27" stopColor="#f8eeea" stopOpacity=".78"/>
          <stop offset=".65" stopColor="#e9dfe2" stopOpacity=".33"/><stop offset="1" stopColor="#ded5db" stopOpacity="0"/>
        </radialGradient>
        <pattern id={id('scratches')} width="209" height="193" patternUnits="userSpaceOnUse" viewBox="0 0 209 193">
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={cuts[0]} stroke="#786f77" strokeWidth=".75" opacity=".38"/>
            <path d={cuts[0]} transform="translate(-.55 -.48)" stroke="#eee6e5" strokeWidth=".78" opacity=".56"/>
            <path d={cuts[1]} stroke="#e7dede" strokeWidth="1.05" opacity=".41"/>
            <path d={cuts[2]} stroke="#888088" strokeWidth=".68" opacity=".40"/>
          </g>
        </pattern>
        <filter id={id('pits')} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".36 .29" numOctaves="2" seed="5" stitchTiles="stitch"/>
          <feColorMatrix values="1.8 0 0 0 -.28  1.8 0 0 0 -.30  1.8 0 0 0 -.29  0 0 0 0 1"/>
        </filter>
        <pattern id={id('fine-grain')} width="93" height="99" patternUnits="userSpaceOnUse" viewBox="0 0 93 99">
          <rect width="93" height="99" filter={paint('pits')}/>
        </pattern>
        <radialGradient id={id('edge')} cx=".51" cy=".45" r=".74">
          <stop offset=".58" stopColor="#675f66" stopOpacity="0"/><stop offset="1" stopColor="#675f66" stopOpacity=".24"/>
        </radialGradient>
        <radialGradient id={id('wear-zone')}><stop stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/></radialGradient>
        <mask id={id('polish-marks')} maskUnits="userSpaceOnUse" x="0" y="0" width="914" height="1316">
          <rect width="914" height="1316" fill="#dfdfdf"/>
          <ellipse rx="104" ry="430" transform="translate(648 416) rotate(39)" fill={paint('wear-zone')}/>
          <ellipse rx="147" ry="225" transform="translate(310 827) rotate(53)" fill={paint('wear-zone')}/>
        </mask>
      </defs>
      <g transform="translate(38 28) scale(.312 .321)">
        <rect width="914" height="1316" fill="#aba2a8"/>
        <rect width="914" height="1316" filter={paint('metal-stock')} opacity=".22"/>
        <rect width="914" height="1316" fill={paint('edge')}/>
        {polish.map(([x,y,rx,ry,tilt,a]) => (<ellipse key={x} rx={rx} ry={ry} transform={'translate('+x+' '+y+') rotate('+tilt+')'} fill={paint('polish')} opacity={a}/>))}
      </g>
      <rect x="53" y="39" width="270" height="410" fill={foil} opacity=".15"/>
      <g transform="translate(38 28) scale(.312 .321)">
        <rect width="914" height="1316" fill={paint('fine-grain')} opacity=".061"/>
        <rect width="914" height="1316" fill={paint('scratches')} mask={paint('polish-marks')} opacity=".60"/>
        <g fill="none" stroke="#e2d8d9" strokeWidth=".72" opacity=".35">
          <path d="M182 374l115-110m3-3 103-92 M432 190l53-49 M76 645l57-62 M292 1086l96-101m3-3 61-60 M745 1266l56-53"/>
        </g>
      </g>
    </g>
  )
}
