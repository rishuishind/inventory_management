import { useEffect, useRef, useState } from 'react'
import { formatQty, formatRupees } from '@shared/format'
import type { Item } from '@shared/types'
import { api, errorMessage } from '../api'
import { ItemFormDialog } from './ItemFormDialog'
import { Modal } from './Modal'
import { useToast } from './Toast'

interface UnknownBarcodeDialogProps {
  barcode: string
  /** Stock In adds the quantity itself, so the new-item form hides opening stock. */
  hideOpeningStock?: boolean
  /** Called with the item the barcode now belongs to (linked or newly created). */
  onItem: (item: Item) => void
  onClose: () => void
}

/**
 * A scanned barcode matched no item. Most of the time the item already exists without a barcode
 * (for example it came from an Excel list), so the first question is "which item is this?".
 * Picking it saves the barcode on that item, and the next scan works by itself.
 * "New item" opens the full item form instead.
 */
export function UnknownBarcodeDialog({ barcode, hideOpeningStock, onItem, onClose }: UnknownBarcodeDialogProps) {
  const toast = useToast()
  const [mode, setMode] = useState<'link' | 'new'>('link')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [active, setActive] = useState(0)
  const [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)

  useEffect(() => {
    const term = q.trim()
    const id = ++latest.current
    if (term.length < 2) {
      setItems([])
      setSearched(false)
      return
    }
    const timer = window.setTimeout(async () => {
      try {
        const found = await api.items.searchWithoutBarcode(term, 8)
        if (id !== latest.current) return
        setItems(found)
        setActive(0)
        setSearched(true)
      } catch {
        // Typing again will retry.
      }
    }, 120)
    return () => window.clearTimeout(timer)
  }, [q])

  async function link(item: Item): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const updated = await api.items.setBarcode(item.id, barcode)
      toast(`Saved. ${barcode} is now ${updated.name}`, 'success')
      onItem(updated)
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  if (mode === 'new') {
    return <ItemFormDialog initialBarcode={barcode} hideOpeningStock={hideOpeningStock} onSaved={onItem} onClose={onClose} />
  }

  return (
    <Modal
      title="New barcode"
      onClose={onClose}
      width={600}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn primary" onClick={() => setMode('new')}>
            It is a new item <kbd>Ctrl+N</kbd>
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="barcode-note">
          <span className="muted">This barcode is not saved on any item yet</span>
          <code className="barcode-chip">{barcode}</code>
        </div>
        <label>
          Which item is it? Type its name
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((a) => (e.key === 'ArrowDown' ? Math.min(a + 1, items.length - 1) : Math.max(a - 1, 0)))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                if (items[active]) void link(items[active])
              } else if (e.key === 'n' && e.ctrlKey) {
                e.preventDefault()
                setMode('new')
              }
            }}
            placeholder="e.g. lays"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {items.length > 0 && (
          <ul className="link-list" role="listbox">
            {items.map((item, i) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  className={i === active ? 'active' : undefined}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => void link(item)}
                >
                  <span className="name">{item.name}</span>
                  <span className="muted">{item.trackStock ? `${formatQty(item.stock)} ${item.unit}` : item.unit}</span>
                  <span className="price">{formatRupees(item.salePrice)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {items.length === 0 && searched && (
          <p className="muted">No item without a barcode matches “{q.trim()}”. Try fewer letters, or add it as a new item.</p>
        )}
        {!searched && (
          <p className="muted">
            Pick the item once and its barcode is saved, so the next scan works by itself. Only items that have no
            barcode yet are shown.
          </p>
        )}
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}
