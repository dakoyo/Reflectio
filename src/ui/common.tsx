import { useEffect, useRef, useState, type ReactNode } from 'react'
import { asBlob, type Binary } from '../rpf/binary'
import { X } from 'lucide-react'
export const go = (...parts: string[]) => {
  location.hash = '/' + parts.map(encodeURIComponent).join('/')
}
export const report = (e: unknown) =>
  window.dispatchEvent(
    new CustomEvent('reflectio-error', {
      detail: e instanceof Error ? e.message : String(e),
    }),
  )
export const run = (fn: () => Promise<unknown>) => {
  void fn().catch(report)
}
export function LocalImage({
  blob,
  alt = '',
  className,
}: {
  blob: Binary
  alt?: string
  className?: string
}) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const value = URL.createObjectURL(asBlob(blob, 'image/png'))
    setUrl(value)
    return () => URL.revokeObjectURL(value)
  }, [blob])
  return url ? <img src={url} alt={alt} className={className} /> : null
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="閉じる" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
export function Brand() {
  return (
    <button
      className="brand"
      aria-label="Reflectio ホームへ"
      onClick={() => go()}
    >
      <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" />
      reflectio.
    </button>
  )
}
export function accentStyle(hex: string, dark: boolean) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const contrast = (channels: number[]) => {
    const [r, g, b] = channels
      .map((c) => c / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  let result = rgb
  for (
    let i = 1;
    i <= 10 && (dark ? contrast(result) < 0.48 : contrast(result) > 0.16);
    i++
  )
    result = rgb.map((c) => Math.round(c + (((dark ? 255 : 0) - c) * i) / 10))
  return 'rgb(' + result.join(',') + ')'
}
