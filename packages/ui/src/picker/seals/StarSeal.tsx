import {useId} from 'react'
import type {SealProps} from './types'
import './star-seal.css'

// Each tip and each valley has a matching curve in the open X.
const star = 'M-.55 -20.5 Q0 -21.8 .55 -20.5 Q1.9 -8.2 5.4 -5.4 Q8.2 -1.9 20.5 -.55 Q21.8 0 20.5 .55 Q8.2 1.9 5.4 5.4 Q1.9 8.2 .55 20.5 Q0 21.8 -.55 20.5 Q-1.9 8.2 -5.4 5.4 Q-8.2 1.9 -20.5 .55 Q-21.8 0 -20.5 -.55 Q-8.2 -1.9 -5.4 -5.4 Q-1.9 -8.2 -.55 -20.5Z'
const glint = 'M0 -4Q.32 -.35 3.3 0Q.32 .35 0 4Q-.32 .35 -3.3 0Q-.32 -.35 0 -4Z'

export default function StarSeal({phase, onClose, miniature, label}: SealProps) {
  const id = useId()
  const paint = (name: string) => `url(#${id}-${name})`
  const mark = (
    <svg className="ml-star-mark" aria-hidden="true" viewBox="-28 -28 56 56" width="56" height="56">
      <defs>
        <clipPath id={id+'-cut'}>
          <path className="ml-star-cut" d={star} />
        </clipPath>
        <linearGradient id={id+'-silver'} x1=".2" x2=".8" y1="0" y2="1">
          <stop stopColor="#b1b4bf" />
          <stop offset=".24" stopColor="#fffdfa" />
          <stop offset=".41" stopColor="#d7dce7" />
          <stop offset=".54" stopColor="#9195a8" />
          <stop offset=".78" stopColor="#f3ede5" />
          <stop offset="1" stopColor="#a7a8b7" />
        </linearGradient>
        <linearGradient id={id+'-edge'} gradientUnits="userSpaceOnUse" x1="0" y1="-22" x2="0" y2="0">
          <stop stopColor="#f6f3ed" />
          <stop offset=".46" stopColor="#9ca4b9" />
          <stop offset=".68" stopColor="#666e85" />
          <stop offset=".94" stopColor="#b5b2b8" />
        </linearGradient>
        <linearGradient id={id+'-flash'}>
          <stop stopColor="#fff8ee" stopOpacity="0" />
          <stop offset=".5" stopColor="#fffefa" />
          <stop offset="1" stopColor="#fff8ee" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id+'-stone'} cx=".32" cy=".22" r=".84">
          <stop stopColor="white" />
          <stop offset=".37" stopColor="#fff5d6" />
          <stop offset=".78" stopColor="#d6b183" />
          <stop offset="1" stopColor="#916b52" />
        </radialGradient>
      </defs>
      <g className="ml-star-orbit" fill={paint('stone')} stroke="#876f62" strokeWidth=".4">
        <path d={glint} transform="translate(13 -13.5)" />
        <path d={glint} transform="translate(-12.5 12) scale(.7)" />
        <circle cx="17.2" cy="-8.6" r=".8" />
      </g>
      <g className="ml-star-turn">
        <path className="ml-star-cut" d={star} fill={paint('silver')} stroke="#42475c" strokeWidth="1.8" strokeLinejoin="round" />
        <g clipPath={paint('cut')}>
          {[0, 90, 180, 270].map(angle => (
            <g key={angle} transform={`rotate(${angle})`}>
              <path d="M0 0V-24L12 -12Z" fill={paint('edge')} />
              <path d="M0 -22V-3L-.8 -4Z" fill="#fffffc" />
              <path d="M0 0L-7 -7L-3.5 -.25Z" fill="#fffceb" fillOpacity=".64" />
            </g>
          ))}
          <path className="ml-star-cut" d={star} fill="none" stroke="#fffbf1" strokeWidth="1.3" />
          <g transform="rotate(32)">
            <rect className="ml-star-flash" x="-6" y="-26" width="12" height="52" fill={paint('flash')} />
          </g>
        </g>
        <path d="M0 -4L4 0L0 4L-4 0Z" fill="#59576a" stroke="#fffcef" strokeWidth=".6" />
        <circle r="2.45" fill={paint('stone')} />
      </g>
    </svg>
  )

  if (miniature) return <span aria-hidden="true" className="ml-star-seal">{mark}</span>
  return (
    <button type="button" className="ml-star-seal" aria-label={label ?? '星芒封印，关闭魔法书'}
      onClick={onClose} disabled={phase !== 'idle'} data-phase={phase}>
      {mark}
    </button>
  )
}
