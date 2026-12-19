import uiClick from '../../../assets/ui-click.wav'
import petAction from '../../../assets/pet-action.wav'

const clips = {ui: uiClick, pet: petAction}
const voices = {ui: [], pet: []}

function addVoice(channel) {
  const player = new Audio(clips[channel])
  player.preload = 'auto'
  voices[channel].push(player)
  return player
}

// The media decoder can prepare these short cues without opening an audio device on the UI thread.
export function prepareSounds(prefs) {
  for (const channel of ['ui', 'pet']) {
    if (prefs[channel + 'Volume'] > 0 && !voices[channel].length) addVoice(channel)
  }
}

export function sound(channel, volume) {
  if (!volume) return
  const pool = voices[channel]
  let player = pool.find(voice => voice.paused || voice.ended)
  if (!player) {
    if (pool.length < 4) player = addVoice(channel)
    else return
  }
  if (player.currentTime) player.currentTime = 0
  player.volume = Math.min(1, volume * .0007)
  void player.play().catch(() => {})
}
