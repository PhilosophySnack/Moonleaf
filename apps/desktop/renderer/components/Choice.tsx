import {useCallback, useRef, useState, type ComponentProps} from 'react'
import * as Select from '@radix-ui/react-select'
import {attachEmerge, attachMenuHighlight, findSelectOrigin, plopIn} from '@goopui/core'
import {styles, usePanelSlot} from './controls'

interface ChoiceProps<T extends string> {
  label: string
  value: T
  options: readonly {id:T, name:string}[]
  onChange: (value:T) => void
}

function Icon({path, className}: {path:string, className?:string}) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}
      aria-hidden="true"><path d={path} /></svg>
  )
}

const scrollButton = 'bg-popover z-10 flex cursor-default items-center justify-center py-1 [&_svg:not([class*=size-])]:size-4'

// Option labels occupy their own slots, including when Radix mounts the
// offscreen list for typeahead. Later buttons keep the same drip patterns.
function ChoiceItem(props: ComponentProps<typeof Select.Item>) {
  usePanelSlot('option')
  return <Select.Item {...props} />
}

// The portal remains mounted until the pressed row and the menu have both finished animating.
function useChoiceMenu() {
  usePanelSlot()
  const [phase, setPhase] = useState<'open' | 'closing' | 'closed'>('closed')
  const trigger = useRef<HTMLButtonElement>(null)
  const surface = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const panel = useRef<ReturnType<typeof attachEmerge> | null>(null)
  const highlight = useRef<ReturnType<typeof attachMenuHighlight> | null>(null)
  const timer = useRef<number | null>(null)
  const chosen = useRef<string | null>(null)
  const pressed = useRef(false)

  // Only the visible portal has a content host. Radix also mounts its items offscreen.
  const bindContent = useCallback((host: HTMLDivElement | null) => {
    if (!host) return
    const element = surface.current!
    const items = list.current!
    const goo = attachEmerge(host, {
      surface: element, anchor: () => trigger.current,
      ready: () => !!host.parentElement?.style.height,
      bloomOrigin: () => findSelectOrigin(items),
      preset: 'playful', flow: true, flowStyle: 'bloom', bloomStart: 'single',
      bridge: true, wobble: true, momentum: true, fade: true,
      openSlosh: true, openDrips: true, closeSlosh: true,
      openDripAmount: 1.3, openDripSize: 1.2, openDripFling: 1.2, surfaceColor: 'popover',
    })
    const blob = attachMenuHighlight(items, {
      preset: 'playful', wobble: true, momentum: true, pop: true, followPointer: true
    })
    panel.current = goo
    highlight.current = blob
    goo.open()
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = null
      goo.destroy()
      blob.destroy()
      panel.current = null
      highlight.current = null
      chosen.current = null
      pressed.current = false
    }
  }, [])

  function requestOpen(next: boolean) {
    if (next) {
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = null
      if (phase === 'closing') panel.current?.open()
      setPhase('open')
      return
    }
    if (phase !== 'open') return
    // A second selection starts a fresh pop. Escape can interrupt a pending one.
    if (timer.current !== null) window.clearTimeout(timer.current)
    const wait = pressed.current ? highlight.current?.pop() : 0
    pressed.current = false
    function close() {
      const duration = panel.current?.close()
      if (duration) {
        setPhase('closing')
        timer.current = window.setTimeout(() => setPhase('closed'), duration)
      } else setPhase('closed')
    }
    if (wait) timer.current = window.setTimeout(close, wait)
    else close()
  }
  return {phase, trigger, surface, list, chosen, pressed, requestOpen, bindContent}
}

export default function Choice<T extends string>({value, options, label, onChange}: ChoiceProps<T>) {
  const menu = useChoiceMenu()
  return (
    <Select.Root value={value} open={menu.phase === 'open'} onOpenChange={menu.requestOpen}
      onValueChange={id => {
        const selected = options.find(option => option.id === id)
        if (!selected) return
        // A closed trigger also supports typeahead. Only a visible menu has
        // a highlight and a check mark to animate.
        if (menu.phase === 'open') {
          menu.pressed.current = true
          menu.chosen.current = id
        }
        onChange(selected.id)
      }}>
      <Select.Trigger ref={menu.trigger} data-slot="select-trigger" data-size="default"
        aria-label={label} className={styles.select}>
        <span className="choice-measure" aria-hidden="true">
          {options.map(o => <span key={o.id}>{o.name}</span>)}
        </span>
        <Select.Value data-slot="select-value" />
        <Icon path="m6 9 6 6 6-6" className="text-muted-foreground size-4 pointer-events-none" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content ref={menu.bindContent} forceMount={menu.phase === 'closing' || undefined}
          data-slot="select-content" position="item-aligned" data-align-trigger="true"
          className={styles.menu}>
          <span ref={menu.surface} data-goop="surface" aria-hidden="true"
            style={{position:'absolute', inset:0, zIndex:-1, pointerEvents:'none', borderRadius:'inherit'}} />
          <Select.ScrollUpButton className={scrollButton+' rounded-t-[inherit]'}>
            <Icon path="m18 15-6-6-6 6" />
          </Select.ScrollUpButton>
          <Select.Viewport data-position="item-aligned" className="choice-viewport">
            <div ref={menu.list} data-slot="select-list" className="relative overflow-clip">
              {options.map(o => (
                <ChoiceItem key={o.id} value={o.id} data-slot="select-item" className={styles.item}
                  onPointerUp={event => {
                    // The opening click releases over the selected row. Radix
                    // cancels that event, so it must not arm the selection pop.
                    if (!event.defaultPrevented) menu.pressed.current = true
                  }}
                  onKeyDown={event => {
                    if (event.key==='Enter' || event.key===' ') menu.pressed.current = true
                  }}>
                  <span data-slot="select-item-indicator" className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
                    <Select.ItemIndicator>
                      <span data-slot="select-item-indicator-mark" className="flex items-center justify-center"
                        style={{transformOrigin:'50% 85%'}}
                        ref={node => {
                          if (node && menu.chosen.current === o.id) {
                            menu.chosen.current = null
                            plopIn(node, {preset:'playful', wobble:true})
                          }
                        }}>
                        <Icon path="M20 6 9 17l-5-5" className="pointer-events-none" />
                      </span>
                    </Select.ItemIndicator>
                  </span>
                  <Select.ItemText>{o.name}</Select.ItemText>
                </ChoiceItem>
              ))}
            </div>
          </Select.Viewport>
          <Select.ScrollDownButton className={scrollButton+' rounded-b-[inherit]'}>
            <Icon path="m6 9 6 6 6-6" />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
