import { createContext, useContext, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

// The original panel reserved four IDs for navigation. Its buttons and selects
// then shared one sequence, which determines each button's resting drops and
// splash trajectory. Allocate on mount so abandoned renders never shift it.
export const PanelSlots = createContext<RefObject<number> | null>(null)
export function usePanelSlot(kind: 'control' | 'option' = 'control') {
  const next = useContext(PanelSlots)
  const slot = useRef<number | null>(null)
  // Offscreen option labels are registered after the visible controls.
  useLayoutEffect(() => { if (kind === 'control') slot.current ??= next ? next.current++ : 0 }, [kind, next])
  useEffect(() => { if (kind === 'option' && next) slot.current ??= next.current++ }, [kind, next])
  return slot
}

// Goop UI component classes used by this panel. See goop.css for the MIT license.
export const styles = {
  small: [
    'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20',
    'dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50',
    'border border-transparent bg-clip-padding font-medium focus-visible:ring-3 aria-invalid:ring-3',
    'active:not-aria-[haspopup]:translate-y-px group/button inline-flex shrink-0 items-center justify-center',
    'whitespace-nowrap transition-all outline-none select-none disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 bg-primary text-primary-foreground [a]:hover:bg-primary/80 h-7',
    'gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg',
    'has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*=size-])]:size-3.5',
    '[--goop-color:var(--primary)] [a]:hover:[--goop-opacity:0.8]',
  ].join(' '),
  button: [
    'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20',
    'dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50',
    'rounded-lg border border-transparent bg-clip-padding text-sm font-medium focus-visible:ring-3',
    'aria-invalid:ring-3 active:not-aria-[haspopup]:translate-y-px [&_svg:not([class*=size-])]:size-4 group/button',
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap transition-all outline-none select-none',
    'disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 bg-primary',
    'text-primary-foreground [a]:hover:bg-primary/80 h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2',
    'has-data-[icon=inline-start]:pl-2 [--goop-color:var(--primary)] [a]:hover:[--goop-opacity:0.8]'
  ].join(' '),
  outline: [
    'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20',
    'dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50',
    'rounded-lg border bg-clip-padding text-sm font-medium focus-visible:ring-3 aria-invalid:ring-3',
    'active:not-aria-[haspopup]:translate-y-px [&_svg:not([class*=size-])]:size-4 group/button inline-flex',
    'shrink-0 items-center justify-center whitespace-nowrap transition-all outline-none select-none',
    'disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 border-border',
    'bg-background hover:bg-muted hover:text-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50',
    'aria-expanded:bg-muted aria-expanded:text-foreground h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2',
    'has-data-[icon=inline-start]:pl-2 [--goop-color:var(--border)]',
    'dark:[--goop-color:oklch(from_var(--input)_l_c_h_/_1)] dark:[--goop-opacity:0.15]',
    '[--goop-fill:var(--background)] hover:[--goop-fill:var(--muted)] aria-expanded:[--goop-fill:var(--muted)]',
    'dark:[--goop-fill:color-mix(in_oklab,var(--input)_30%,transparent)]',
    'dark:hover:[--goop-fill:color-mix(in_oklab,var(--input)_50%,transparent)]'
  ].join(' '),
  ghost: [
    'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20',
    'dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50',
    'rounded-lg border border-transparent bg-clip-padding text-sm font-medium focus-visible:ring-3',
    'aria-invalid:ring-3 active:not-aria-[haspopup]:translate-y-px [&_svg:not([class*=size-])]:size-4 group/button',
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap transition-all outline-none select-none',
    'disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 hover:bg-muted',
    'hover:text-foreground dark:hover:bg-muted/50 aria-expanded:bg-muted aria-expanded:text-foreground h-8 gap-1.5',
    'px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [--goop-color:var(--muted)]',
    '[--goop-opacity:0] hover:[--goop-opacity:1] active:[--goop-opacity:1] aria-expanded:[--goop-opacity:1]',
    'dark:hover:[--goop-opacity:0.5] dark:active:[--goop-opacity:0.5] dark:aria-expanded:[--goop-opacity:1]'
  ].join(' '),
  swatch: [
    'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20',
    'dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50',
    'border border-transparent bg-clip-padding text-sm font-medium focus-visible:ring-3 aria-invalid:ring-3',
    'active:not-aria-[haspopup]:translate-y-px [&_svg:not([class*=size-])]:size-4 group/button inline-flex',
    'shrink-0 items-center justify-center whitespace-nowrap transition-all outline-none select-none',
    'disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 hover:bg-muted',
    'hover:text-foreground dark:hover:bg-muted/50 aria-expanded:bg-muted aria-expanded:text-foreground size-7',
    'rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg [--goop-color:var(--muted)]',
    '[--goop-opacity:0] hover:[--goop-opacity:1] active:[--goop-opacity:1] aria-expanded:[--goop-opacity:1]',
    'dark:hover:[--goop-opacity:0.5] dark:active:[--goop-opacity:0.5] dark:aria-expanded:[--goop-opacity:1]'
  ].join(' '),
  switch: [
    'data-[state=unchecked]:bg-input focus-visible:border-ring focus-visible:ring-ring/50',
    'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive',
    'dark:aria-invalid:border-destructive/50 dark:data-[state=unchecked]:bg-input/80 shrink-0 rounded-full border',
    'border-transparent focus-visible:ring-3 aria-invalid:ring-3 data-[size=default]:h-[18.4px]',
    'data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6 peer group/switch relative inline-flex',
    'items-center transition-all outline-none after:absolute after:-inset-x-3 after:-inset-y-2',
    'data-disabled:cursor-not-allowed data-disabled:opacity-50 [--goop-switch-thumb:var(--background)]',
    'dark:data-[goop-switch-state=unchecked]:[--goop-switch-thumb:var(--foreground)]',
    'dark:data-[goop-switch-state=checked]:[--goop-switch-thumb:var(--primary-foreground)]',
    '[--goop-switch-fill:var(--primary)] data-[state=checked]:bg-input dark:data-[state=checked]:bg-input/80'
  ].join(' '),
  switchThumb: [
    'bg-background dark:data-[state=unchecked]:bg-foreground dark:data-[state=checked]:bg-primary-foreground',
    'rounded-full group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3',
    'group-data-[size=default]/switch:data-[state=checked]:translate-x-[calc(100%-2px)]',
    'group-data-[size=sm]/switch:data-[state=checked]:translate-x-[calc(100%-2px)]',
    'group-data-[size=default]/switch:data-[state=unchecked]:translate-x-0',
    'group-data-[size=sm]/switch:data-[state=unchecked]:translate-x-0 pointer-events-none block ring-0',
    'transition-transform'
  ].join(' '),
  slider: [
    'data-vertical:min-h-40 relative flex w-full touch-none items-center select-none data-disabled:opacity-50',
    'data-vertical:h-full data-vertical:w-auto data-vertical:flex-col'
  ].join(' '),
  track: [
    'bg-muted rounded-full data-horizontal:h-1 data-vertical:w-1 relative grow overflow-hidden',
    'data-horizontal:w-full data-vertical:h-full'
  ].join(' '),
  range: [
    'bg-primary absolute select-none data-horizontal:h-full data-vertical:w-full'
  ].join(' '),
  thumb: [
    'border-ring ring-ring/50 relative size-3 rounded-full border bg-white transition-[color,box-shadow]',
    'after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3',
    'block shrink-0 select-none disabled:pointer-events-none disabled:opacity-50'
  ].join(' '),
  tabList: [
    'rounded-lg p-0.75 group-data-[orientation=horizontal]/tabs:h-8 data-[variant=line]:rounded-none',
    'group/tabs-list inline-flex w-fit items-center justify-center text-muted-foreground',
    'group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col bg-muted',
    'main-tabs'
  ].join(' '),
  tab: [
    'gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium',
    '[&_svg:not([class*=size-])]:size-4 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 relative',
    'inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center whitespace-nowrap text-foreground/60',
    'transition-all group-data-[orientation=vertical]/tabs:w-full',
    'group-data-[orientation=vertical]/tabs:justify-start hover:text-foreground focus-visible:border-ring',
    'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring',
    'disabled:pointer-events-none disabled:opacity-50 dark:text-muted-foreground dark:hover:text-foreground',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 group-data-[variant=line]/tabs-list:bg-transparent',
    'group-data-[variant=line]/tabs-list:data-[state=active]:bg-transparent',
    'dark:group-data-[variant=line]/tabs-list:data-[state=active]:border-transparent',
    'dark:group-data-[variant=line]/tabs-list:data-[state=active]:bg-transparent',
    'data-[state=active]:text-foreground dark:data-[state=active]:text-foreground after:absolute',
    'after:bg-foreground after:opacity-0 after:transition-opacity',
    'group-data-[orientation=horizontal]/tabs:after:inset-x-0',
    'group-data-[orientation=horizontal]/tabs:after:bottom-[-5px]',
    'group-data-[orientation=horizontal]/tabs:after:h-0.5 group-data-[orientation=vertical]/tabs:after:inset-y-0',
    'group-data-[orientation=vertical]/tabs:after:-right-1 group-data-[orientation=vertical]/tabs:after:w-0.5',
    'group-data-[variant=line]/tabs-list:data-[state=active]:after:opacity-100'
  ].join(' '),
  select: [
    'border-input data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50',
    'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20',
    'dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50',
    'gap-1.5 rounded-lg border bg-transparent py-2 pr-2 pl-2.5 text-sm transition-colors select-none',
    'focus-visible:ring-3 aria-invalid:ring-3 data-[size=default]:h-8 data-[size=sm]:h-7',
    'data-[size=sm]:rounded-[min(var(--radius-md),10px)] *:data-[slot=select-value]:gap-1.5',
    '[&_svg:not([class*=size-])]:size-4 flex w-fit items-center justify-between whitespace-nowrap outline-none',
    'disabled:cursor-not-allowed disabled:opacity-50 *:data-[slot=select-value]:line-clamp-1',
    '*:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center [&_svg]:pointer-events-none',
    '[&_svg]:shrink-0 choice'
  ].join(' '),
  menu: [
    'text-popover-foreground [--goop-color:var(--popover)] min-w-36 rounded-lg relative z-50',
    'max-h-(--radix-select-content-available-height) outline-hidden choice-menu'
  ].join(' '),
  item: [
    'focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground gap-1.5 rounded-md',
    'py-1 pr-8 pl-1.5 text-sm [&_svg:not([class*=size-])]:size-4 *:[span]:last:flex *:[span]:last:items-center',
    '*:[span]:last:gap-2 relative flex w-full cursor-default items-center outline-hidden select-none',
    'data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0'
  ].join(' '),
}
