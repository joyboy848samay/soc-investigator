import { useLayoutEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react'
import { Ellipsis, Search, X, type LucideIcon } from 'lucide-react'

type ButtonProps = ComponentProps<'button'>

export function Button({ primary, className, ...props }: ButtonProps & { primary?: boolean }) {
  return <button type="button" className={['button', primary && 'primary', className].filter(Boolean).join(' ')} {...props} />
}

export function IconButton({ label, icon: Icon, className, ...props }: ButtonProps & { label: string; icon: LucideIcon }) {
  return <button type="button" className={['icon-button', className].filter(Boolean).join(' ')} aria-label={label} title={label} {...props}><Icon /></button>
}

export function SearchField({ value, change, label = 'Search investigations', placeholder, autoFocus, className, inputProps }: {
  label?: string
  placeholder?: string
  value: string
  change: (value: string) => void
  autoFocus?: boolean
  className?: string
  inputProps?: ComponentProps<'input'>
}) {
  return <label className={['search', className].filter(Boolean).join(' ')}>
    <Search />
    <input {...inputProps} autoFocus={autoFocus} type="search" aria-label={inputProps?.['aria-label'] ?? label} placeholder={placeholder ?? label + '…'}
      value={value} onChange={event => change(event.target.value)} />
  </label>
}

export function Message({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return <section className="message">
    <span className="tile"><Icon /></span>
    <h2>{title}</h2>
    {children}
  </section>
}

interface DialogProps {
  title: string
  busy: boolean
  cancel: () => void
  children: ReactNode
}

export function Dialog({ title, busy, cancel, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => dialog.close()
  }, [])

  return <dialog aria-labelledby={heading} ref={ref} onCancel={event => {
    event.preventDefault()
    if (!busy) cancel()
  }}>
    <div className="flex items-center justify-between">
      <h2 id={heading}>{title}</h2>
      <IconButton label="Close" icon={X} onClick={cancel} disabled={busy} />
    </div>
    {children}
  </dialog>
}

interface Action {
  label: string
  icon: LucideIcon
  run: () => void
}

export function Actions({ name, actions }: { name: string; actions: Action[] }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  return <>
    <IconButton label={'Case actions for ' + name} icon={Ellipsis} ref={trigger} popoverTarget={id} />
    <div className="actions" ref={panel} popover="auto" id={id} onToggle={event => {
      const menu = event.currentTarget
      if (event.newState !== 'open') return
      const rect = trigger.current!.getBoundingClientRect()
      menu.style.left = Math.max(8, rect.right - menu.offsetWidth) + 'px'
      menu.style.top = (rect.bottom + menu.offsetHeight < innerHeight
        ? rect.bottom : Math.max(8, rect.top - menu.offsetHeight)) + 'px'
      menu.querySelector('button')?.focus()
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) {
        event.currentTarget.hidePopover()
      }
    }}>
      {actions.map(({ label, icon: Icon, run }) => <button key={label} onClick={() => {
        panel.current?.hidePopover()
        trigger.current?.focus()
        run()
      }}><Icon />{label}</button>)}
    </div>
  </>
}
