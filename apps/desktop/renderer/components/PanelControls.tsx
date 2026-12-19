import {useLayoutEffect, useRef, type ComponentPropsWithoutRef} from 'react'
import {attachGoop, attachSwitch} from '@goopui/core'
import {renderPanelDrops} from '@ui/panel-drops.js'
import {styles, usePanelSlot} from './controls'

const hosts = {default:'fill', outline:'stroke', ghost:'hover'} as const

interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
  variant?: keyof typeof hosts
  size?: 'icon-sm' | 'sm'
}

// Keep the goo simulation stable while React updates the label or disabled state.
function seedFrom(id: string) {
  let seed = 2166136261
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619)
  return seed >>> 0
}

export function Button({variant, size, className='', children, disabled, ...props}: ButtonProps) {
  const slot = usePanelSlot()
  const root = useRef<HTMLButtonElement>(null)
  const handle = useRef<ReturnType<typeof attachGoop> | null>(null)
  const host = hosts[variant ?? 'default']
  const classes = size === 'sm' ? styles.small : size === 'icon-sm' ? styles.swatch
    : variant && variant !== 'default' ? styles[variant] : styles.button

  useLayoutEffect(() => {
    const element = root.current!
    const goo = attachGoop(element, {
      preset: 'playful', escapeRenderer: renderPanelDrops,
      seed: seedFrom('v-' + slot.current), cssVars: host === 'stroke', disabled: element.disabled,
    })
    element.dataset.goopActive = ''
    element.style.backgroundColor = 'transparent'
    if (host === 'stroke') element.style.borderColor = 'transparent'
    handle.current = goo
    return () => {
      goo.destroy()
      handle.current = null
      delete element.dataset.goopActive
      element.style.backgroundColor = ''
      element.style.borderColor = ''
    }
  }, [host, slot])
  useLayoutEffect(() => {
    handle.current?.update({disabled: !!disabled})
  }, [disabled])

  return (
    <button ref={root} data-slot="button" data-variant={variant} data-size={size} disabled={disabled}
      data-goop-host={host} className={(classes+' '+className).trim()}
      {...props}>
      <span data-goop-label="" className="inline-flex items-center justify-center gap-[inherit]">{children}</span>
    </button>
  )
}

interface ToggleProps {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

export function Toggle({label, checked, disabled, onChange}: ToggleProps) {
  const root = useRef<HTMLButtonElement>(null)
  const handle = useRef<ReturnType<typeof attachSwitch> | null>(null)
  const state = checked ? 'checked' : 'unchecked'

  useLayoutEffect(() => {
    const element = root.current!
    const goo = attachSwitch(element, {preset: 'playful', checked: element.dataset.state === 'checked'})
    handle.current = goo
    return () => { goo.destroy(); handle.current = null }
  }, [])
  useLayoutEffect(() => { handle.current?.update({checked}) }, [checked])

  return (
    <div className="row">
      <span>{label}</span>
      <button ref={root} role="switch" type="button" aria-label={label} aria-checked={checked}
        data-state={state} data-slot="switch" data-size="default" data-disabled={disabled ? '' : undefined}
        className={styles.switch} data-goop-host="switch" data-goop-active=""
        disabled={disabled} onClick={() => onChange(!checked)}>
        <span data-state={state} data-slot="switch-thumb" className={styles.switchThumb}
          style={{backgroundColor:'transparent'}} />
      </button>
    </div>
  )
}
