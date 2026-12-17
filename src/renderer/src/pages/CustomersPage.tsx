import { Banknote, Pencil, Plus, Search, UserPlus, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { displayDate, formatRupees } from '@shared/format'
import type { Customer, CustomerEntry } from '@shared/types'
import { api, errorMessage } from '../api'
import { CustomerFormDialog } from '../components/CustomerFormDialog'
import { useToast } from '../components/Toast'
import { ReminderWhatsAppButton } from '../components/WhatsAppActions'
import { CustomerAmountDialog } from './customers/CustomerAmountDialog'
import './customers/customers.css'

function balanceText(balance: number) {
  return balance < 0 ? `${formatRupees(-balance)} in credit` : formatRupees(balance)
}

const activityLabels = {
  opening: 'Opening balance',
  sale: 'Credit bill',
  cancel: 'Bill cancelled',
  payment: 'Payment received',
  manual_charge: 'Credit added without a bill'
}

function AccountHistory({ customer }: { customer: Customer }) {
  const [entries, setEntries] = useState<CustomerEntry[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api.customers.history(customer.id).then(
      (rows) => { if (active) setEntries(rows) },
      (err: unknown) => { if (active) setError(errorMessage(err)) }
    )
    return () => { active = false }
  }, [customer.id])
  if (error) return <p className="form-error" role="alert">{error}</p>
  if (!entries) return <p className="muted">Loading account history…</p>
  if (entries.length === 0) return <p className="muted">Credit and payments will appear here.</p>
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Date</th><th>Entry</th><th className="num">Amount</th></tr></thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td>{displayDate(entry.createdAt)}</td>
              <td>
                {activityLabels[entry.kind]}
                {(entry.billNo || entry.note) && <small className="customer-entry-detail">{entry.billNo || entry.note}</small>}
              </td>
              <td className="num nowrap">{entry.amount > 0 && '+'}{formatRupees(entry.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CustomersPage() {
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [dialog, setDialog] = useState<'new' | 'edit' | 'payment' | 'credit' | null>(null)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const customer = customers.find((row) => row.id === selectedId)

  useEffect(() => {
    let active = true
    setLoading(true)
    setListError('')
    api.customers.list(query).then(
      (rows) => {
        if (active) {
          setCustomers(rows)
          setLoading(false)
        }
      },
      (err: unknown) => {
        if (active) {
          setListError(errorMessage(err))
          setCustomers([])
          setLoading(false)
        }
      }
    )
    return () => { active = false }
  }, [query, revision])

  function saved(row: Customer) {
    if (dialog === 'new' || dialog === 'edit') setQuery('')
    setCustomers((rows) => [row, ...rows.filter((old) => old.id !== row.id)])
    setSelectedId(row.id)
    setDialog(null)
    setRevision((n) => n + 1)
    toast(dialog === 'credit' ? 'Credit added' : dialog === 'payment' ? 'Payment recorded' : 'Customer saved', 'success')
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Customers</h1>
        <button type="button" className="btn primary" onClick={() => setDialog('new')}>
          <UserPlus size={17} /> Add customer
        </button>
      </header>
      <div className="split customer-columns">
        <section className="panel customer-directory">
          <div className="search-box customer-search">
            <Search size={18} aria-hidden />
            <input type="search" aria-label="Find customer" placeholder="Find name or phone number" value={query}
              onChange={(event) => { setQuery(event.target.value); setSelectedId(null) }} />
          </div>
          {listError ? <p className="form-error" role="alert">{listError}</p> :
            loading ? <p className="empty">Loading customers…</p> :
            customers.length === 0 ? <div className="empty"><Users size={36} strokeWidth={1.4} />
              <p>{query ? 'No matching customers.' : 'No customers yet.'}</p></div> : (
              <div className="table-wrap"><table className="table customer-list">
                <thead><tr><th>Customer</th><th className="num">Balance due</th></tr></thead>
                <tbody>{customers.map((row) => (
                  <tr key={row.id} className={row.id === selectedId ? 'selected' : ''} onClick={() => setSelectedId(row.id)}>
                    <td><button type="button" className="customer-name" onClick={() => setSelectedId(row.id)}>{row.name}</button>
                      {row.phone && <small className="customer-phone">{row.phone}</small>}</td>
                    <td className="num">{balanceText(row.balance)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
        </section>
        <section className="panel customer-account">
          {!customer ? <div className="empty"><p>Select a customer to see their account.</p></div> : (
            <>
              <div className="customer-account-head">
                <div><h2>{customer.name}</h2>
                  {customer.phone && <span className="muted">{customer.phone}</span>}
                </div>
                <button type="button" className="btn sm" onClick={() => setDialog('edit')}><Pencil size={15} /> Edit customer</button>
              </div>
              <div className="customer-balance">
                <span>{customer.balance < 0 ? 'Credit in customer’s favour' : 'Balance due'}</span>
                <strong>{formatRupees(Math.abs(customer.balance))}</strong>
              </div>
              <div className="row-actions">
                <button type="button" className="btn primary" onClick={() => setDialog('credit')}><Plus size={18} /> Add credit</button>
                {customer.balance > 0 && <>
                  <button type="button" className="btn success" onClick={() => setDialog('payment')}><Banknote size={18} /> Record payment</button>
                  {customer.phone && <ReminderWhatsAppButton customerId={customer.id} />}
                </>}
              </div>
              <h2>Account history</h2>
              <AccountHistory key={`${customer.id}-${revision}`} customer={customer} />
            </>
          )}
        </section>
      </div>
      {dialog === 'new' && <CustomerFormDialog onSaved={saved} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && customer && <CustomerFormDialog customer={customer} onSaved={saved} onClose={() => setDialog(null)} />}
      {(dialog === 'payment' || dialog === 'credit') && customer && (
        <CustomerAmountDialog action={dialog} customer={customer} onSaved={saved} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}
