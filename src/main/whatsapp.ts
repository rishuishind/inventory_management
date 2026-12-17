import { clipboard, shell } from 'electron'
import { displayDate, formatQty, formatRupees } from '@shared/format'
import { normalizeWhatsAppPhone, phoneHint } from '@shared/whatsapp'
import type { Bill, Settings } from '@shared/types'

export function receiptMessage(bill: Bill, settings: Settings): string {
  const lines = [
    settings.shopName,
    settings.shopAddress,
    bill.gstMode !== 'none' && settings.gstin ? `GSTIN ${settings.gstin}` : '',
    `Bill ${bill.billNo} · ${displayDate(bill.createdAt)}`,
    bill.status === 'cancelled' ? 'CANCELLED' : '',
    ...bill.lines.map(line =>
      `${line.name} · ${formatQty(line.qty)} ${line.unit} × ${formatRupees(line.price)} = ${formatRupees(line.amount)}`
    ),
    bill.discount ? `Discount −${formatRupees(bill.discount)}` : '',
    bill.gstMode === 'regular'
      ? `CGST ${formatRupees(bill.cgst)} · SGST ${formatRupees(bill.sgst)}${bill.pricesIncludeGst ? ' (included)' : ''}`
      : '',
    bill.roundOff ? `Round off ${formatRupees(bill.roundOff)}` : '',
    `Total ${formatRupees(bill.total)}`,
    bill.status === 'cancelled' ? '' : bill.paymentMode === 'credit'
      ? 'Added to your credit account'
      : `Paid by ${{ cash: 'cash', upi: 'UPI', card: 'card' }[bill.paymentMode]}`,
    settings.receiptFooter
  ]
  return lines.filter(Boolean).join('\n')
}

export function reminderMessage(name: string, balance: number, shopName: string): string {
  if (balance <= 0) throw new Error('This customer has no amount due.')
  return `Hello ${name}, your balance due at ${shopName} is ${formatRupees(balance)}. Please pay when you next visit. Thank you.`
}

/** On Windows, long external URLs can be rejected or truncated. Keep the full bill available to paste. */
export async function openWhatsApp(phone: string, message: string): Promise<'prefilled' | 'copied'> {
  const digits = normalizeWhatsAppPhone(phone)
  if (!digits) throw new Error(phoneHint)
  const chat = `https://wa.me/${digits}`
  const link = `${chat}?text=${encodeURIComponent(message)}`
  const copy = link.length > 2000
  if (copy) clipboard.writeText(message)
  try {
    await shell.openExternal(copy ? chat : link)
  } catch {
    throw new Error('Could not open WhatsApp. Check your browser and try again.')
  }
  return copy ? 'copied' : 'prefilled'
}
