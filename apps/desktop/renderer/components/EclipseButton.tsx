import {useState} from 'react'
import './eclipse-button.css'

export default function EclipseButton({label, onQuit}: {label:string, onQuit:()=>Promise<void>}) {
  const [closing,setClosing] = useState(false)

  async function quit() {
    if (closing) return
    setClosing(true)
    try {
      // Don't depend on animationend: switching tabs can hide the footer mid-eclipse.
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await new Promise(resolve => setTimeout(resolve, 260))
      }
      await onQuit()
    } finally {
      setClosing(false)
    }
  }

  return (
    <button className="quit-pet" type="button" disabled={closing} onClick={quit}>
      <span className="eclipse-key" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="38" height="38" fill="none">
          <defs>
            <linearGradient id="lunar-silver" x1=".23" y1="0" x2=".77" y2="1">
              <stop stopColor="#fffdf4" />
              <stop offset=".25" stopColor="#b5b5bc" />
              <stop offset=".49" stopColor="#fffef6" />
              <stop offset=".76" stopColor="#bcbcc4" />
              <stop offset="1" stopColor="#fff9ed" />
            </linearGradient>
          </defs>
          <g fill="url(#lunar-silver)" stroke="#fffdf0" strokeWidth=".35">
            <path d="M15.7 7.9A12.75 12.75 0 1 0 30.65 13Q31.7 15.45 31.7 18.2
              A10.45 10.45 0 0 1 10.8 18.2Q10.8 12.1 15.7 7.9Z" />
            <rect x="18.6" y="6.6" width="2.8" height="13.6" rx="1.4" />
          </g>
          <path fill="#ffe5af" d="M27.9 6.45Q28.3 10.1 31.65 10.6Q28.3 11 27.9 14.7
            Q27.5 11 24.15 10.6Q27.5 10.1 27.9 6.45Z" />
        </svg>
      </span>
      {label}
    </button>
  )
}
