import type {ReactNode} from 'react'

export default function CardTilt({children}: {children: ReactNode}) {
  return <span className="card-tilt">{children}</span>
}
