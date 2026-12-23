export type SceneCommand = 'visit' | 'install' | 'import' | 'cancel' | 'enter' | 'remove' | 'leave'
export type ScenePhase = 'absent' | 'installing' | 'installed' | 'open' | 'removing'
export type SceneIssue = 'source' | 'space' | 'integrity' | 'unsafe' | 'busy' | 'launch' | 'storage'
export interface SceneInfo {
  id: string
  title: string
  description: string
  archive: string
  archiveBytes: number
  diskBytes: number
  previousBytes?: number
  source: 'local' | 'download' | 'file'
  phase: ScenePhase
  progress: number
  error?: SceneIssue
}
