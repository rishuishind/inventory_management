import { type SubmitEvent, useRef, useState } from 'react'
import { formatRupees, paiseToInput, parseMoney } from '@shared/format'
import type { Customer } from '@shared/types'
import { api, errorMessage } from '../../api'
import { Modal } from '../../components/Modal'

interface CustomerAmountDialogProps {
  customer: Customer
  action: 'payment' | 'credit'
  onSaved: (customer: Customer) => void
  onClose: () => void
}

export function CustomerAmountDialog({ customer, action, onSaved, onClose }: CustomerAmountDialogProps) {
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const amount = parseMoney(text)
  const addingCredit = action === 'credit'
  const tooMuch = !addingCredit && amount !== null && amount > customer.balance
  const valid = amount !== null && Number.isSafeInteger(amount) && amount > 0 && !tooMuch
  const nextBalance = valid ? customer.balance + (addingCredit ? amount : -amount) : customer.balance

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!valid || pending.current) return
    pending.current = true
    setSaving(true)
    try {
      const updated = addingCredit
        ? await api.customers.addCredit(customer.id, amount, note)
        : await api.customers.repay(customer.id, amount)
      onSaved(updated)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <Modal title={addingCredit ? 'Add credit' : 'Record payment'} width={420} onClose={() => { if (!pending.current) onClose() }}
      footer={<>
        <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className="btn success" form="customer-amount-form" disabled={!valid || saving}>
          {addingCredit ? 'Save credit' : 'Save payment'}
        </button>
      </>}>
      <form id="customer-amount-form" className="stack" onSubmit={submit}>
        <p><b>{customer.name}</b>{addingCredit ? ' · Add to their account without a bill.' : <> owes <b>{formatRupees(customer.balance)}</b>.</>}</p>
        <label>{addingCredit ? 'Amount to add (₹)' : 'Amount received (₹)'}
          <input autoFocus type="number" inputMode="decimal" min="0.01" max={addingCredit ? undefined : paiseToInput(customer.balance)}
            step="0.01" required value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        {addingCredit && <label>Note (optional)
          <input value={note} placeholder="e.g. Loose tea and sugar" onChange={(event) => setNote(event.target.value)} />
        </label>}
        {valid && <p>
          {nextBalance < 0 ? 'Credit left in customer’s favour' : addingCredit ? 'New balance due' : 'Balance after payment'}{' '}
          <b>{formatRupees(Math.abs(nextBalance))}</b>
        </p>}
        {tooMuch && <p className="form-error">The payment is more than the amount due.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
