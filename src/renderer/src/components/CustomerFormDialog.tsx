import { type SubmitEvent, useRef, useState } from 'react'
import { parseMoney } from '@shared/format'
import type { Customer } from '@shared/types'
import { api, errorMessage } from '../api'
import { Modal } from './Modal'

interface CustomerFormProps {
  customer?: Customer
  initialName?: string
  onSaved: (customer: Customer) => void
  onClose: () => void
}

export function CustomerFormDialog({ customer, initialName, onSaved, onClose }: CustomerFormProps) {
  const [name, setName] = useState(customer?.name ?? initialName ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [opening, setOpening] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (pending.current) return
    const openingBalance = opening.trim() ? parseMoney(opening) : 0
    if (!name.trim()) return setError('Enter the customer’s name.')
    if (openingBalance === null || !Number.isSafeInteger(openingBalance) || openingBalance < 0) {
      return setError('Enter a valid opening balance.')
    }
    pending.current = true
    setSaving(true)
    try {
      const saved = await api.customers.save({
        id: customer?.id,
        name: name.trim(),
        phone: phone.trim(),
        ...(!customer && { openingBalance })
      })
      onSaved(saved)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <Modal title={customer ? 'Edit customer' : 'Add customer'} onClose={() => { if (!pending.current) onClose() }} width={440}
      footer={<>
        <button type="button" className="btn" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" form="customer-form" disabled={saving}>Save customer</button>
      </>}>
      <form id="customer-form" className="stack" onSubmit={submit}>
        <label>Customer name<input autoFocus value={name} required onChange={(event) => setName(event.target.value)} /></label>
        <label>Phone number (optional)<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        {!customer && <label>Opening balance (₹)
          <input type="number" inputMode="decimal" step="0.01" min="0" value={opening} placeholder="0"
            onChange={(event) => setOpening(event.target.value)} />
          <small className="muted">Enter any amount already owed from your notebook.</small>
        </label>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
