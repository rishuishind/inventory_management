import assert from 'node:assert/strict'

// Exercise the real renderer, IPC, receipt formatting and ledger. Stop at the OS browser boundary.
export async function checkWhatsApp({ app, page, call }) {
  await app.evaluate(({ shell }) => {
    globalThis.testChats = []
    globalThis.originalOpen = shell.openExternal
    shell.openExternal = async (url) => {
      if (globalThis.testBrowserUnavailable) throw new Error('Test browser unavailable')
      globalThis.testChats.push(url)
    }
  })
  try {
    await page.keyboard.press('F1')
    await page.locator('.quick-btn', { hasText: 'Samosa' }).click()
    await page.keyboard.press('F12')
    await page.getByLabel('Open receipt in WhatsApp').check()
    await page.getByRole('textbox', { name: 'Customer’s WhatsApp number' }).fill('98765 43210')
    await page.getByRole('button', { name: 'Save bill' }).click()
    await page.locator('.cart .empty').waitFor()
    await page.getByText('Press Send in WhatsApp.', { exact: false }).first().waitFor()
    const bill = await call('bills.last')
    assert.equal(bill.customerPhone, '+919876543210')
    let chats = await app.evaluate(() => globalThis.testChats)
    assert.equal(chats.length, 1)
    const delivery = new URL(chats[0])
    assert.equal(delivery.origin, 'https://wa.me')
    assert.equal(delivery.pathname, '/919876543210')
    const message = delivery.searchParams.get('text')
    assert.ok(message.includes(bill.billNo) && message.includes('Samosa') && message.includes('₹15'))

    const customer = await call('customers.save', { name: 'Reminder test', phone: '98765 00001', openingBalance: 44800 })
    await call('customers.repay', customer.id, 10000)
    await page.keyboard.press('F7')
    await page.getByRole('button', { name: customer.name, exact: true }).click()
    await page.getByRole('button', { name: 'WhatsApp reminder' }).click()
    await page.waitForFunction(() => !document.querySelector('.customer-account .row-actions button:last-child')?.disabled)
    chats = await app.evaluate(() => globalThis.testChats)
    const reminder = new URL(chats.at(-1))
    assert.equal(reminder.pathname, '/919876500001')
    assert.match(reminder.searchParams.get('text'), /Reminder test.*₹348/)

    await app.evaluate(() => { globalThis.testBrowserUnavailable = true })
    await page.keyboard.press('F1')
    await page.locator('.quick-btn', { hasText: 'Samosa' }).click()
    await page.keyboard.press('F12')
    await page.getByLabel('Open receipt in WhatsApp').check()
    await page.getByRole('textbox', { name: 'Customer’s WhatsApp number' }).fill('9876543210')
    await page.getByRole('button', { name: 'Save bill' }).click()
    await page.getByText(/Bill saved.*Try WhatsApp again from Bills/).waitFor()
    const saved = await call('bills.last')
    assert.equal(saved.id, bill.id + 1)
    assert.equal(saved.status, 'paid')
    await page.locator('.cart .empty').waitFor()
  } finally {
    await app.evaluate(({ shell }) => {
      shell.openExternal = globalThis.originalOpen
      delete globalThis.originalOpen
      delete globalThis.testBrowserUnavailable
      delete globalThis.testChats
    })
  }
}
