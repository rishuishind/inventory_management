import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clipboard, shell } from 'electron'
import { DEFAULT_SETTINGS } from '@shared/types'
import { normalizeWhatsAppPhone } from '@shared/whatsapp'
import { sampleBill } from '../../src/main/receipt'
import { openWhatsApp, receiptMessage, reminderMessage } from '../../src/main/whatsapp'

vi.mock('electron', () => ({
  shell: { openExternal: vi.fn() },
  clipboard: { writeText: vi.fn() }
}))

beforeEach(() => vi.clearAllMocks())

describe('WhatsApp handoff', () => {
  it.each(['9876543210', '09876543210', '+91 (98765) 43210', '0091-9876543210', '919876543210'])(
    'recognises the Indian mobile number in %s', number => {
      expect(normalizeWhatsAppPhone(number)).toBe('919876543210')
    }
  )
  it('requires international format for foreign numbers and rejects links and malformed inputs', () => {
    expect(normalizeWhatsAppPhone('+1 415-555-1234')).toBe('14155551234')
    for (const bad of ['', '123', '9876543210?x=y', '+91 1234567890', 'https://example.org', '0044+20123']) {
      expect(normalizeWhatsAppPhone(bad)).toBeNull()
    }
  })
  it('opens a chat with the exact text, including line breaks and special characters', async () => {
    const message = 'A & B\nMilk ₹48.00 #1'
    await expect(openWhatsApp('9876543210', message)).resolves.toBe('prefilled')
    const url = new URL(vi.mocked(shell.openExternal).mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://wa.me/919876543210')
    expect(url.searchParams.get('text')).toBe(message)
    expect(clipboard.writeText).not.toHaveBeenCalled()
  })
  it('copies the complete text for long bills and opens only the customer chat', async () => {
    const message = 'Milk ₹48.00\n'.repeat(180)
    await expect(openWhatsApp('9876543210', message)).resolves.toBe('copied')
    expect(clipboard.writeText).toHaveBeenCalledWith(message)
    expect(shell.openExternal).toHaveBeenCalledWith('https://wa.me/919876543210')
  })
  it('keeps customer data out of errors when the browser fails to open', async () => {
    vi.mocked(shell.openExternal).mockRejectedValueOnce(new Error('detail including link and phone'))
    await expect(openWhatsApp('9876543210', 'hello')).rejects.toThrow(/^Could not open WhatsApp\. Check your browser and try again\.$/)
    await expect(openWhatsApp('missing', 'hello')).rejects.toThrow('mobile number')
    expect(shell.openExternal).toHaveBeenCalledTimes(1)
  })
  it('uses the saved bill amounts and labels a cancelled or credit bill correctly', () => {
    const bill = sampleBill(DEFAULT_SETTINGS)
    bill.paymentMode = 'credit'
    bill.status = 'credit'
    const text = receiptMessage(bill, DEFAULT_SETTINGS)
    expect(text).toContain(bill.billNo)
    expect(text).toContain('Tea · 2 pcs × ₹10.00 = ₹20.00')
    expect(text).toContain('Total ₹70.00')
    expect(text).toContain('Added to your credit account')
    bill.status = 'cancelled'
    const cancelled = receiptMessage(bill, DEFAULT_SETTINGS)
    expect(cancelled).toContain('CANCELLED')
    expect(cancelled).not.toContain('Added to your credit account')
  })
  it('uses the current balance and skips reminders when nothing is due', () => {
    expect(reminderMessage('Laxmi Devi', 44800, 'Canteen')).toContain('Laxmi Devi, your balance due at Canteen is ₹448.00')
    expect(() => reminderMessage('Laxmi Devi', 0, 'Canteen')).toThrow('no amount due')
  })
})
