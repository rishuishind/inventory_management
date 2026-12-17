import { useEffect, useState } from 'react'
import { formatMoney } from '@shared/format'
import type { Customer } from '@shared/types'
import { api, errorMessage } from '../../api'
import { CustomerFormDialog } from '../../components/CustomerFormDialog'
import { Modal } from '../../components/Modal'

export function ChooseCustomerDialog({ onPick, onClose }: {
  onPick: (customer: Customer) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Customer[]>([])
  const [error, setError] = useState('')
  const [create, setCreate] = useState(false)
  useEffect(() => {
    let active = true
    api.customers.list(query).then(
      (rows) => { if (active) setMatches(rows) },
      (err: unknown) => { if (active) setError(errorMessage(err)) }
    )
    return () => { active = false }
  }, [query])

  if (create) {
    return <CustomerFormDialog initialName={query} onSaved={onPick} onClose={() => setCreate(false)} />
  }
  return (
    <Modal title="Choose customer" onClose={onClose} footer={
      <button type="button" className="btn primary" onClick={() => setCreate(true)}>New customer</button>
    }>
      <div className="stack">
        <label>Find by name or phone
          <input autoFocus value={query} onChange={(e) => {
            setMatches([])
            setError('')
            setQuery(e.target.value)
          }} onKeyDown={(e) => {
            if (e.key === 'Enter' && matches.length === 1) {
              e.preventDefault()
              onPick(matches[0])
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              e.currentTarget.closest('.modal')?.querySelector<HTMLButtonElement>('.customer-choices button')?.focus()
            }
          }} />
        </label>
        {error ? <p className="form-error">{error}</p> : matches.length ? (
          <div className="customer-choices">
            {matches.map((customer) => (
              <button type="button" key={customer.id} onClick={() => onPick(customer)}>
                <span><b>{customer.name}</b>{customer.phone && <small>{customer.phone}</small>}</span>
                <span>{customer.balance >= 0 ? 'Due' : 'Advance'} ₹{formatMoney(Math.abs(customer.balance))}</span>
              </button>
            ))}
          </div>
        ) : <p className="muted">No matching customers. Choose New customer to add one.</p>}
      </div>
    </Modal>
  )
}
