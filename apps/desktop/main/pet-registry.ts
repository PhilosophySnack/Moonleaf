import type { WebContents } from 'electron'
import type { PetWindow } from './pet-window.ts'

// Track both identities together so closing a pet also stops its input.
export function createPetRegistry(onRemoved: (pet: PetWindow) => void) {
  const pets = new Map<string, PetWindow>()
  const bySender = new Map<WebContents, PetWindow>()

  function forget(pet: PetWindow, contents: WebContents) {
    if (pets.get(pet.id) !== pet) return
    pets.delete(pet.id)
    bySender.delete(contents)
    onRemoved(pet)
  }

  function register(pet: PetWindow) {
    const contents = pet.window.webContents
    pets.set(pet.id, pet)
    bySender.set(contents, pet)
    pet.window.once('closed', () => forget(pet, contents))
  }

  // Electron can deliver 'closed' during destroy() or later. Always finish
  // removing the instance before acknowledging the command, exactly once.
  function putAway(pet: PetWindow) {
    if (pets.get(pet.id) !== pet) return
    const contents = pet.window.webContents
    pet.window.destroy()
    forget(pet, contents)
  }

  function residents() {
    return [...pets.values()].filter(pet => !pet.pending)
  }

  return { pets, bySender, register, putAway, residents }
}
