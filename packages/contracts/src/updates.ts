export type UpdateAction = 'check' | 'autoOn' | 'autoOff' | 'later' | 'skip' | 'install' | 'cancel' | 'read' | 'ready'

export interface UpdateInfo {
  current: string
  automatic: boolean
  phase: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'preparing' | 'restarting' | 'installed' | 'rollback'
  release?: {
    version: string
    notes: string
    size: number
  }
  error?: 'unavailable' | 'network' | 'unsupported' | 'invalid' | 'install' | 'space' | 'dev' | 'permission' | 'macTrust'
  progress?: number
  deferred?: boolean
  unread: boolean
}
