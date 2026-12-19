export interface SealProps {
  phase: 'idle' | 'closing' | 'closed' | 'opening'
  onClose: () => void
  miniature?: boolean
  label?: string
}
