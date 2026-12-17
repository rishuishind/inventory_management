import { type SubmitEvent, useState } from 'react'
import { normalizeWhatsAppPhone, phoneHint } from '@shared/whatsapp'
import { api, errorMessage } from '../api'
import { Modal } from './Modal'
import { useToast } from './Toast'

function instructions(mode: 'prefilled' | 'copied'): string {
  return mode === 'copied'
    ? 'Message copied. Paste it into the WhatsApp chat, then press Send.'
    : 'Press Send in WhatsApp. If the number is unavailable, close the chat.'
}

export async function openReceiptWhatsApp(billId: number, phone: string): Promise<string> {
  return instructions(await api.whatsapp.receipt(billId, phone))
}

export function ReceiptWhatsAppButton({ billId, phone }: { billId: number; phone: string }) {
  const [editing, setEditing] = useState(false)
  const [number, setNumber] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function open(recipient: string): Promise<void> {
    setBusy(true)
    try {
      toast(await openReceiptWhatsApp(billId, recipient))
      setEditing(false)
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: SubmitEvent): void {
    e.preventDefault()
    if (!busy && normalizeWhatsAppPhone(number)) void open(number)
  }

  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => {
        setNumber(phone)
        setEditing(true)
      }}>WhatsApp receipt</button>
      {editing && (
        <Modal title="WhatsApp receipt" width={400} onClose={() => setEditing(false)}>
          <form onSubmit={submit} className="stack">
            <label>Customer phone number
              <input autoFocus type="tel" value={number} onChange={e => setNumber(e.target.value)} />
            </label>
            <small className="muted">{phoneHint}</small>
            <button className="btn primary" disabled={busy || !normalizeWhatsAppPhone(number)}>Open WhatsApp</button>
          </form>
        </Modal>
      )}
    </>
  )
}

export function ReminderWhatsAppButton({ customerId }: { customerId: number }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  async function open(): Promise<void> {
    setBusy(true)
    try {
      toast(instructions(await api.whatsapp.reminder(customerId)))
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }
  return <button type="button" className="btn" disabled={busy} onClick={() => void open()}>WhatsApp reminder</button>
}
