import { useState, useRef, useEffect, useLayoutEffect, ReactNode } from 'react'
import { Check, ChevronsUpDown } from 'lucide-react'

export interface DropdownOption<T extends string = string> {
  value: T
  label: string
  icon?: ReactNode
}

interface CustomDropdownProps<T extends string = string> {
  value: T
  onChange: (value: T) => void
  options: DropdownOption<T>[]
  className?: string
  buttonClassName?: string
  menuClassName?: string
  placeholder?: string
}

export function CustomDropdown<T extends string = string>({
  value,
  onChange,
  options,
  className = '',
  buttonClassName = '',
  menuClassName = '',
  placeholder = 'Select option',
}: CustomDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [alignRight, setAlignRight] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useLayoutEffect(() => {
    if (!isOpen || !containerRef.current || !menuRef.current) return
    const triggerRect = containerRef.current.getBoundingClientRect()
    const menuWidth = menuRef.current.offsetWidth
    const wouldOverflowRight = triggerRect.left + menuWidth > window.innerWidth - 12
    const fitsOnLeft = triggerRect.right - menuWidth >= 12
    setAlignRight(wouldOverflowRight && fitsOnLeft)
  }, [isOpen, options])

  const selectedOption = options.find((opt) => opt.value === value)
  const hasAnyIcon = options.some((opt) => Boolean(opt.icon))

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setAlignRight(false)
          setIsOpen((prev) => !prev)
        }}
        className={`h-8.5 pl-3 pr-2.5 rounded-[6px] bg-[#141414] hover:bg-[#1c1c1c] border border-white/[0.1] flex items-center justify-between gap-2.5 text-xs font-semibold text-white cursor-pointer select-none transition-colors ${buttonClassName}`}
      >
        <span className="truncate">{selectedOption?.label || placeholder}</span>
        <ChevronsUpDown className="size-3 text-white/50 shrink-0" />
      </button>

      {/* Dropdown Menu Popup */}
      {isOpen && (
        <div
          ref={menuRef}
          className={`absolute ${alignRight ? 'right-0' : 'left-0'} top-full mt-1.5 z-50 min-w-full w-max max-w-[calc(100vw-24px)] rounded-[6px] bg-[#141414] border border-white/[0.1] p-1 shadow-2xl flex flex-col gap-0.5 animate-in fade-in-50 zoom-in-95 duration-100 ${menuClassName}`}
        >
          {options.map((option) => {
            const isSelected = option.value === value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value)
                  setIsOpen(false)
                }}
                className="w-full px-2.5 py-2 rounded-[4px] flex items-center gap-2.5 text-[12.5px] font-medium text-white bg-transparent hover:bg-[#1c1c1c] transition-colors cursor-pointer border-none text-left whitespace-nowrap"
              >
                <div className="size-3.5 flex items-center justify-center shrink-0 text-white">
                  {isSelected ? (
                    <Check className="size-3.5 stroke-[2.5] text-white" />
                  ) : hasAnyIcon || option.icon ? (
                    option.icon
                  ) : null}
                </div>
                <span className="truncate">{option.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
