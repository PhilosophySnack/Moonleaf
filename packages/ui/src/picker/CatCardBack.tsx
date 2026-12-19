import {useId} from 'react'
import {crown,upper,lower,outerTails,stars,beads,crescent,tail,fibers} from './cat-card-engraving'

export default function CatCardBack({surface}: {surface: 'graphite' | 'pearl'}) {
  const uid=useId()
  const id= (name: string) =>uid+'-'+name
  const href= (name: string) =>'#'+id(name)
  const paint= (name: string) =>'url('+href(name)+')'
  return (
    <svg className={surface === 'graphite' ? 'spellbook-surface cat-card-back graphite' : 'spellbook-surface cat-card-back'} data-surface={surface} viewBox="86 40 880 1408" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('stock')} x2=".72" y2="1"><stop stopColor="var(--base-high)"/><stop offset=".54" stopColor="var(--base)"/><stop offset="1" stopColor="var(--base-low)"/></linearGradient>
        <linearGradient id={id('foil')} data-silver-light="foil" gradientUnits="userSpaceOnUse" x1="173" y1="507" x2="787" y2="916">
          <stop stopColor="var(--foil-shadow,#3c3843)" stopOpacity=".32"/><stop offset=".25" stopColor="var(--foil-shadow,#57525e)" stopOpacity=".09"/>
          <stop offset=".47" stopColor="var(--foil-light,#f4ede6)" stopOpacity=".30"/><stop offset=".57" stopColor="var(--foil-tip,#fffdf3)" stopOpacity=".60"/>
          <stop offset=".76" stopColor="var(--foil-light,#e8e9ed)" stopOpacity=".16"/><stop offset="1" stopColor="var(--foil-shadow,#514c57)" stopOpacity=".23"/>
        </linearGradient>
        <linearGradient id={id('metal')} data-silver-light="metal" gradientUnits="userSpaceOnUse" x1="332" y1="569" x2="567" y2="730" spreadMethod="reflect">
          <stop stopColor="var(--alloy-shadow,#716a70)"/><stop offset=".17" stopColor="var(--alloy-mid,#a19a9b)"/><stop offset=".32" stopColor="var(--alloy-worn,#d0cac4)"/>
          <stop offset=".445" stopColor="var(--alloy-light,#eee9de)"/><stop offset=".485" stopColor="var(--alloy-tip,#f5f2ea)"/><stop offset=".58" stopColor="var(--alloy-light,#dfdad3)"/>
          <stop offset=".76" stopColor="var(--alloy-mid,#aba6aa)"/><stop offset=".91" stopColor="var(--alloy-dark,#85818a)"/><stop offset="1" stopColor="var(--alloy-shadow,#746e74)"/>
        </linearGradient>
        <radialGradient id={id('edge-patina')} cx=".45" cy=".43" r=".7" gradientTransform="translate(.45 .43) scale(1.05 1.12) translate(-.45 -.43)">
          <stop offset=".26" stopColor="#504a52" stopOpacity="0"/><stop offset=".76" stopColor="var(--patina,#5b5051)" stopOpacity=".08"/><stop offset="1" stopColor="var(--patina,#393339)" stopOpacity=".34"/>
        </radialGradient>
        {/* Static tarnish in a seamless tile. Only the two light gradients move. */}
        <filter id={id('tarnish-cloud')} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".022 .035" numOctaves="3" seed="17" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values={surface==='graphite'
            ? '0 0 0 0 .19  0 0 0 0 .14  0 0 0 0 .075  2.15 0 0 0 -.82'
            : '0 0 0 0 .22  0 0 0 0 .20  0 0 0 0 .22  1.85 0 0 0 -.72'}/>
        </filter>
        <pattern id={id('tarnish')} width="368" height="283" patternUnits="userSpaceOnUse" viewBox="0 0 184 142" preserveAspectRatio="none">
          <rect width="184" height="142" filter={paint('tarnish-cloud')}/>
        </pattern>
        {surface==='graphite' && (<>
          {/* Fine, parallel graphite laminations; the gold has its own wear pattern. */}
          <filter id={id('laminations')} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".083 .34" numOctaves="2" seed="29" stitchTiles="stitch"/>
            <feColorMatrix type="matrix" values="0 0 0 0 .55  0 0 0 0 .56  0 0 0 0 .58  1.45 0 0 0 -.55"/>
          </filter>
          <pattern id={id('graphite-grain')} width="208" height="168" patternUnits="userSpaceOnUse" patternTransform="rotate(-21)">
            <rect width="208" height="168" filter={paint('laminations')}/>
          </pattern>
          <radialGradient id={id('rubbed-graphite')}>
            <stop stopColor="#abb0b4" stopOpacity=".21"/><stop offset=".43" stopColor="#91979d" stopOpacity=".12"/><stop offset="1" stopColor="#777c83" stopOpacity="0"/>
          </radialGradient>
          <radialGradient id={id('graphite-reflection')}>
            <stop stopColor="#d2d6d8" stopOpacity=".24"/><stop offset=".25" stopColor="#c1c6c9" stopOpacity=".17"/><stop offset=".63" stopColor="#a0a8ae" stopOpacity=".065"/><stop offset="1" stopColor="#888d95" stopOpacity="0"/>
          </radialGradient>
          <clipPath id={id('graphite-face')}><rect x="101" y="56" width="850" height="1377" rx="72"/></clipPath>
        </>)}
        <linearGradient id={id('rim')} x1="0" y1="0" x2=".62" y2="1"><stop stopColor="var(--alloy-tip,#fbf1ec)"/><stop offset=".17" stopColor="var(--alloy-mid,#c9bab9)"/><stop offset=".41" stopColor="var(--alloy-shadow,#8d818a)"/><stop offset=".73" stopColor="var(--alloy-worn,#d1c5c5)"/><stop offset="1" stopColor="var(--alloy-light,#f5e9e2)"/></linearGradient>
        <linearGradient id={id('cat')} x1=".38" y1="0" x2=".58" y2="1"><stop stopColor="var(--relief-high)"/><stop offset=".14" stopColor="var(--relief)"/><stop offset=".82" stopColor="var(--relief-low)"/><stop offset="1" stopColor="var(--relief)"/></linearGradient>
        <linearGradient id={id('moon')} x1=".26" y1="0" x2=".59" y2="1">
          <stop stopColor="var(--alloy-tip,#fff9f3)"/><stop offset=".17" stopColor="var(--alloy-light,#e5dadb)"/><stop offset=".43" stopColor="var(--moon-mid)"/><stop offset=".78" stopColor="var(--moon-low)"/><stop offset="1" stopColor="var(--moon-foot)"/>
        </linearGradient>
        <radialGradient id={id('bead')} cx=".3" cy=".2" r=".82"><stop stopColor="var(--alloy-tip,#fff9ee)"/><stop offset=".38" stopColor="var(--alloy-worn,#e2d6d2)"/><stop offset="1" stopColor="var(--alloy-shadow,#8d808c)"/></radialGradient>
        <linearGradient id={id('fade')} x1="0" y1="0" x2="0" y2="1"><stop offset=".07" stopColor="white"/><stop offset=".61" stopColor="white"/><stop offset="1" stopColor="#1c1c1c"/></linearGradient>
        <linearGradient id={id('right-fade')} gradientUnits="userSpaceOnUse" x1="553" y1="0" x2="821" y2="0"><stop stopColor="white"/><stop offset="1" stopColor="#181818"/></linearGradient>
        <linearGradient id={id('left-fade')} gradientUnits="userSpaceOnUse" x1="520" y1="0" x2="184" y2="0"><stop stopColor="white"/><stop offset="1" stopColor="#242424"/></linearGradient>
        <pattern id={id('fibers')} width="116" height="116" patternUnits="userSpaceOnUse">
          <path d={fibers[0]} fill="none" stroke="var(--fiber-light,#fff5ec)" strokeWidth=".95" opacity=".32"/>
          <path d={fibers[1]} fill="none" stroke="var(--fiber-dark,#3a3443)" strokeWidth=".75" opacity=".45"/>
          <path d={fibers[2]} fill="none" stroke="var(--fiber-mid,#b4a8b3)" strokeWidth="1.2" opacity=".4"/>
        </pattern>
        <pattern id={id('scuffs')} width="157" height="129" patternUnits="userSpaceOnUse" fill="none" strokeLinecap="round">
          <path d="M8 18q12-5.2 21-10 M36 8l4-1.8 M39 40l8-4 M95 55q9-5 17-9 M76 92l4-2 M103 105l14-6.7 M22 110l7-3" stroke="var(--incision,#57545a)" strokeWidth="1.15"/>
          <path d="M8 19q10-4.5 16-7.5 M96 56l12-6 M105 105.5l9-4" stroke="var(--fine-edge,#fff9ed)" strokeWidth=".9"/>
        </pattern>
        <mask id={id('tail-fade')} maskUnits="userSpaceOnUse" x="115" y="935" width="822" height="465"><rect x="115" y="935" width="822" height="465" fill={paint('fade')}/></mask>
        {['left','right'].map((side) => (<mask id={id(side+'-tip')} key={side} maskUnits="userSpaceOnUse" x="115" y="530" width="822" height="875">
          <rect x="115" y="530" width="822" height="875" fill="white"/>
          <rect x="115" y="1326" width="822" height="79" fill={paint(side+'-fade')}/>
        </mask>))}
        <g id={id('tracks')} fill="none">
          <path d={crown} strokeWidth="1.65"/>{upper.map((d) => (<path key={d} d={d} strokeWidth="2.1"/>))}
          {lower.map((d,i) => (<path key={d} d={d} strokeWidth="1.85" mask={paint((i?'left':'right')+'-tip')}/>))}
          <path d={outerTails} strokeWidth="1.45" mask={paint('tail-fade')}/>
        </g>
        <path id={id('star')} d="M0 -60 C2 -10 4 -3 56 0 C6 2 3 7 0 60 C-2 9 -5 3 -56 0 C-5 -2 -2 -8 0 -60Z"/>
        <clipPath id={id('star-faces')}>
          {stars.map(([x,y,w,h],i) => (<use key={i} href={href('star')} transform={'translate('+x+' '+y+') scale('+w/56+' '+h/60+')'}/>))}
        </clipPath>
        <g id={id('cat-body')}>
          <path id={id('haunch')} d="M528 746 C547 714 572 702 600 707 C642 709 664 744 657 782 C652 814 617 837 575 840 C531 842 502 830 486 803Z"/>
          <path id={id('head')} d="M434 780 C427 773 426 763 428 748 Q416 729 411 700 Q410 697 414 698 Q435 701 456 719 Q477 703 502 705 Q518 684 536 673 Q541 670 542 680 L542 725 Q553 745 549 763 C543 780 522 800 505 806 Q477 815 454 797Z"/>
          <path id={id('paw')} d="M505 821 C504 803 522 787 544 778 Q567 768 592 771 C553 773 529 791 517 812 Q511 827 526 834 Q508 832 505 821Z"/>
        </g>
        <clipPath id={id('cat-silhouette')}>{['haunch','head','paw'].map((part) => (<use key={part} href={href(part)}/>))}</clipPath>
        <filter id={id('emboss')} filterUnits="userSpaceOnUse" x="398" y="660" width="276" height="185"><feGaussianBlur stdDeviation="3.5"/></filter>
        <path id={id('crest')} d="M411 700 Q414 693 455 717 Q477 701 502 705 Q523 679 536 674 M544 723 C582 696 637 704 652 750 M506 816 C511 794 556 764 590 771"/>
      </defs>
      <rect x="87.5" y="41.5" width="877" height="1405" rx="85" fill={paint('rim')} stroke="var(--alloy-shadow,#746a76)" strokeWidth="2.6"/>
      <rect x="91.5" y="45.5" width="869" height="1397" rx="82" fill="none" stroke={paint('metal')} strokeWidth="6.5"/>
      {surface==='graphite' && (<rect x="91.5" y="45.5" width="869" height="1397" rx="82" fill="none" stroke={paint('tarnish')} strokeWidth="3.2" opacity=".52"/>)}
      <rect x="99" y="54" width="854" height="1381" rx="73" fill={paint('stock')} stroke="var(--alloy-dark,#695f6b)" strokeWidth="2.7"/>
      <rect x="101" y="56" width="850" height="1377" rx="72" fill={paint('edge-patina')}/>
      <rect x="101" y="56" width="850" height="1377" rx="72" fill={paint('foil')} opacity="var(--field-sheen)"/>
      {surface==='graphite' && (<g clipPath={paint('graphite-face')}>
        <ellipse cx="240" cy="340" rx="268" ry="110" transform="rotate(-36 240 340)" fill={paint('rubbed-graphite')}/>
        <ellipse cx="817" cy="1168" rx="260" ry="95" transform="rotate(-42 817 1168)" fill={paint('rubbed-graphite')} opacity=".83"/>
        <rect x="100" y="55" width="852" height="1379" fill={paint('graphite-grain')} opacity=".30"/>
        <g className="graphite-stock-glint">
          <ellipse cx="526" cy="744" rx="545" ry="171" transform="rotate(-30 526 744)" fill={paint('graphite-reflection')}/>
        </g>
      </g>)}
      {surface!=='graphite' && (<>
        <rect x="101" y="56" width="850" height="1377" rx="72" fill={paint('tarnish')} opacity="var(--field-patina)"/>
        <rect x="100" y="55" width="852" height="1379" rx="73" fill={paint('fibers')} opacity=".24"/>
      </>)}
      <rect x="101" y="56" width="850" height="1377" rx="72" fill="none" stroke="var(--fine-edge,#f9f0eb)" strokeWidth="1.7"/>
      <rect x="119" y="78" width="815" height="1336" rx="49" fill="none" stroke="var(--recess)" strokeWidth="3.2" transform="translate(.3 1.7)"/>
      <rect x="119" y="78" width="815" height="1336" rx="49" fill="none" stroke={paint('metal')} strokeWidth="2.25"/>
      <use href={href('tracks')} stroke="var(--recess)" transform="translate(.9 2.6)"/>
      <use href={href('tracks')} stroke="var(--line)"/>
      <use href={href('tracks')} stroke={paint('metal')} opacity=".78"/>
      {surface==='graphite' && (<use href={href('tracks')} stroke={paint('tarnish')} opacity=".57"/>)}
      <path d="M527 79 V194" stroke={paint('metal')} strokeWidth="1.3"/>
      {stars.map(([x,y,w,h],i) => (<g key={i} transform={'translate('+x+' '+y+') scale('+w/56+' '+h/60+')'}>
        <use href={href('star')} transform="translate(.9 2.3)" fill="var(--recess)" stroke="var(--recess)" strokeWidth="1.5"/>
        <use href={href('star')} fill={paint('rim')} stroke="var(--fine-edge,#ede2dc)" strokeWidth="1"/>
        <path d="M0 0L0 -58C-2 -10 -4 -3 -53 0Z" fill="var(--alloy-tip,#fff6f0)" opacity=".97"/>
        <path d="M0 0L54 0C6 2 3 7 0 57Z" fill="var(--alloy-shadow,#887c86)" opacity=".84"/>
      </g>))}
      <rect x="116" y="101" width="819" height="1290" clipPath={paint('star-faces')} fill={paint('metal')} opacity=".45"/>
      {beads.map(([x,y,r],i) => (<g key={i}>
        <circle cx={x+.8} cy={y+1.8} r={r+1} fill="var(--recess)"/>
        <circle cx={x} cy={y} r={r} fill={paint('bead')} stroke="var(--fine-edge,#eaded8)" strokeWidth="1.2"/>
      </g>))}
      <g strokeLinecap="round" strokeLinejoin="round">
        <path d={tail} fill={paint('metal')} stroke="var(--recess)" strokeWidth="2"/>
        <path d="M609 673 C659 658 694 735 674 785" fill="none" stroke="var(--fine-edge,#f5e7e3)" strokeWidth="1.9"/>
        <use href={href('cat-body')} fill={paint('cat')} stroke="var(--recess)" strokeWidth="5" transform="translate(.65 1.7)"/>
        <use href={href('cat-body')} fill={paint('cat')} stroke={paint('rim')} strokeWidth="2.7"/>
        <use href={href('cat-body')} fill={paint(surface==='graphite'?'metal':'foil')} opacity="var(--relief-sheen,.34)"/>
        <g clipPath={paint('cat-silhouette')}>
          <use href={href('crest')} transform="translate(0 1.8)" fill="none" stroke="var(--crest)" strokeWidth="12" opacity=".62" filter={paint('emboss')}/>
        </g>
        <use href={href('cat-body')} fill={paint(surface==='graphite'?'tarnish':'fibers')} opacity=".38"/>
        <use href={href('crest')} fill="none" stroke="var(--crest)" strokeWidth="3.8"/>
        <use href={href('crest')} fill="none" stroke={paint('metal')} strokeWidth="2.4"/>
        <g fill="none" stroke="var(--crest)" strokeWidth="2.4">
          <path d="M417 705Q435 714 442 725 M419 712l11 15 M535 685q-9 8-14 21 M535 694l-7 12"/>
          <path d="M450 767q8 5 18 4l6 4 M507 770q3-6 11-9 8-3 13-8 M491 789q5 1 11-2l-5 6Z M497 793q1 8 8 8m-8-6q-2 8-10 7"/>
        </g>
        <path d={crescent} transform="translate(1.6 4)" fill="var(--recess)"/>
        <path d={crescent} fill={paint('moon')} stroke="var(--rim-dark)" strokeWidth="1.65"/>
        <path d={crescent} fill={paint('metal')} opacity=".55"/>
        <path d={crescent} fill={paint('tarnish')} opacity="var(--moon-patina,.24)"/>
        <path d="M559 535 C479 530 407 604 407 686 C403 756 436 809 498 828 C433 814 398 759 400 690 C402 610 470 535 559 535Z" fill="var(--incision,#625d65)" opacity=".58"/>
        <path d={crescent} fill={paint('scuffs')} opacity=".36"/>
        <path d="M574 536 C489 514 407 557 370 629 C401 557 496 535 528 535 Q557 532 574 536Z" fill="var(--alloy-tip,#fffbf5)"/>
        <path d="M410 740 C430 818 537 870 620 823 C558 859 467 843 429 794 Q415 774 410 740Z" fill="var(--fine-edge,#f4e9e3)" opacity=".8"/>
        {surface!=='graphite' && (<path d={crescent} fill={paint('fibers')} opacity=".56"/>)}
        <path d="M359 665 C376 584 471 514 565 534 M385 792 C429 858 526 885 611 833" fill="none" stroke="var(--fine-edge,#f9eeea)" strokeWidth="2"/>
        <path d="M461 787 Q432 778 406 783 M466 792 Q431 787 406 797 M470 796 Q436 795 416 805 M527 780 Q550 765 569 760" fill="none" stroke={paint('metal')} strokeWidth="1.7"/>
      </g>
    </svg>
  )
}
