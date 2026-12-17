import { toLocalDateTime } from '@shared/format'
import type { Customer, CustomerEntry, CustomerInput } from '@shared/types'
import { normalizeWhatsAppPhone } from '@shared/whatsapp'
import { type DB, likeEscape, transaction } from '../db/database'

const CUSTOMER_COLUMNS = `c.id, c.name, c.phone,
  COALESCE((SELECT SUM(e.amount) FROM customer_entries e WHERE e.customer_id = c.id), 0) AS balance`

export function getCustomer(db: DB, id: number): Customer | null {
  const row = db.prepare(`SELECT ${CUSTOMER_COLUMNS} FROM customers c WHERE c.id = ?`).get(id)
  return row ? (row as unknown as Customer) : null
}

export function listCustomers(db: DB, q = ''): Customer[] {
  const term = `%${likeEscape(q.trim())}%`
  return db.prepare(`SELECT ${CUSTOMER_COLUMNS} FROM customers c
    WHERE c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\'
    ORDER BY c.name COLLATE NOCASE, c.id`).all(term, term) as unknown as Customer[]
}

export function customerHistory(db: DB, id: number): CustomerEntry[] {
  return db.prepare(`SELECT e.id, e.created_at AS createdAt, e.kind, e.amount, e.bill_id AS billId,
    b.bill_no AS billNo, e.note FROM customer_entries e LEFT JOIN bills b ON b.id = e.bill_id
    WHERE e.customer_id = ? ORDER BY e.id DESC`).all(id) as unknown as CustomerEntry[]
}

export function customerPhone(input = ''): string {
  if (!input.trim()) return ''
  const number = normalizeWhatsAppPhone(input)
  if (!number) throw new Error('Enter a valid phone number, or leave it blank.')
  return '+' + number
}

export function saveCustomer(db: DB, input: CustomerInput): Customer {
  const name = input.name.trim()
  if (!name) throw new Error('Enter the customer’s name.')
  const phone = customerPhone(input.phone)
  const opening = input.openingBalance ?? 0
  if (!Number.isSafeInteger(opening) || opening < 0) throw new Error('Enter a valid opening balance.')
  return transaction(db, () => {
    let id = input.id
    if (id == null) {
      id = Number(db.prepare('INSERT INTO customers (name, phone) VALUES (?, ?)').run(name, phone).lastInsertRowid)
      if (opening > 0) {
        db.prepare(`INSERT INTO customer_entries (customer_id, created_at, kind, amount)
          VALUES (?, ?, 'opening', ?)`).run(id, toLocalDateTime(new Date()), opening)
      }
    } else {
      if (opening !== 0) throw new Error('An opening balance can only be added to a new account.')
      const updated = db.prepare('UPDATE customers SET name = ?, phone = ? WHERE id = ?').run(name, phone, id)
      if (!updated.changes) throw new Error('Customer not found.')
    }
    return getCustomer(db, id)!
  })
}

export function addCustomerCredit(db: DB, id: number, amount: number, note: string): Customer {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter a credit amount greater than zero.')
  return transaction(db, () => {
    const customer = getCustomer(db, id)
    if (!customer) throw new Error('Customer not found.')
    if (!Number.isSafeInteger(customer.balance + amount)) throw new Error('The new balance is too large.')
    db.prepare(`INSERT INTO customer_entries (customer_id, created_at, kind, amount, note)
      VALUES (?, ?, 'manual_charge', ?, ?)`).run(id, toLocalDateTime(new Date()), amount, note.trim())
    return getCustomer(db, id)!
  })
}

export function repayCustomer(db: DB, id: number, amount: number): Customer {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter a payment greater than zero.')
  return transaction(db, () => {
    const customer = getCustomer(db, id)
    if (!customer) throw new Error('Customer not found.')
    if (amount > customer.balance) throw new Error('The payment is more than the amount due.')
    db.prepare(`INSERT INTO customer_entries (customer_id, created_at, kind, amount)
      VALUES (?, ?, 'payment', ?)`).run(id, toLocalDateTime(new Date()), -amount)
    return getCustomer(db, id)!
  })
}
