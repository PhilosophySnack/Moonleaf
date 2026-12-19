export default function Sky({i}:{i:number}) {
  return <><div className="sky">
          <svg viewBox="0 0 500 400" fill="none" aria-hidden="true">
            <defs><path id={'star'+i} d="M0 -10Q1 0 8 0Q1 1 0 10Q-1 1 -8 0Q-1 0 0 -10" fill="currentColor"/></defs>
            <g stroke="currentColor" strokeWidth=".8">
              <circle cx="250" cy="208" r="168" opacity=".22"/><circle cx="250" cy="208" r="154" strokeDasharray="1 6" opacity=".65"/>
              <ellipse cx="250" cy="208" rx="224" ry="65" transform="rotate(-24 250 208)" opacity=".25"/>
              <path d="M40 134l26 20 39-26M396 236l32 20 31-34" opacity=".34"/>
            </g>
            <g fill="currentColor" opacity=".67"><circle cx="40" cy="134" r="2.3"/><circle cx="66" cy="154" r="2"/><circle cx="428" cy="256" r="2"/><circle cx="459" cy="222" r="2.4"/><circle cx="326" cy="58" r="3"/><circle cx="116" cy="308" r="2.4"/></g>
            <use href={'#star'+i} transform="translate(105 128) scale(.75)"/><use href={'#star'+i} transform="translate(381 102) scale(1.15)"/><use href={'#star'+i} transform="translate(395 93) scale(.46)"/><use href={'#star'+i} transform="translate(396 236) scale(.65)"/><use href={'#star'+i} transform="translate(56 266) scale(.8)"/>
          </svg>
        </div>
        <div className="floor"></div></>
}
