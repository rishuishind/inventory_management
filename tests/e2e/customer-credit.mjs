import assert from 'node:assert/strict'

export async function checkCustomerCredit({ page, call, shot, base }) {
  await call('items.save', {
    ...base, name: 'Milk packet', barcode: '8900001111110', salePrice: 4800, gstRate: 0, openingStock: 10
  })
  await call('items.save', {
    ...base, name: 'Milk crate', barcode: '8900001111127', salePrice: 40000, gstRate: 0, openingStock: 10
  })
  async function startCreditSale(barcode) {
    await page.keyboard.press('F1')
    const scan = page.locator('.item-search input')
    await scan.fill(barcode)
    await scan.press('Enter')
    await page.locator('.cart-table tbody tr').waitFor()
    await page.keyboard.press('F12')
    await page.keyboard.press('F4')
    await page.getByRole('dialog', { name: 'Choose customer' }).waitFor()
  }
  async function saveSale() {
    await page.getByRole('button', { name: /Save bill/ }).click()
    await page.locator('.cart .empty').waitFor()
    return call('bills.last')
  }
  async function openAccount() {
    await page.getByRole('navigation').getByRole('button', { name: /Customers/ }).click()
    await page.getByRole('button', { name: 'Laxmi Devi', exact: true }).click()
    await page.locator('.customer-account table tbody tr').first().waitFor()
  }

  // Create a customer while the bill is open. A missing phone must never prevent credit.
  await startCreditSale('8900001111110')
  await page.getByRole('button', { name: 'New customer' }).click()
  await page.getByLabel('Customer name').fill('Laxmi Devi')
  await page.getByRole('button', { name: 'Save customer' }).click()
  const milkBill = await saveSale()
  assert.equal(milkBill.paymentMode, 'credit')
  assert.equal(milkBill.total, 4800)
  assert.equal(milkBill.customerName, 'Laxmi Devi')
  const accountId = milkBill.customerId
  assert.equal((await call('customers.get', accountId)).balance, 4800)

  // Enter selects a single search match on the next visit.
  await startCreditSale('8900001111127')
  await page.getByLabel('Find by name or phone').fill('Laxmi')
  await page.locator('.customer-choices button', { hasText: 'Laxmi Devi' }).waitFor()
  await page.getByLabel('Find by name or phone').press('Enter')
  await page.getByRole('dialog', { name: 'Payment' }).waitFor()
  assert.match(await page.locator('.pay-account').innerText(), /₹448\.00/)
  assert.equal((await call('bills.last')).id, milkBill.id, 'Choosing a customer must not save the bill')
  await shot(page, '13-credit-checkout')
  const crateBill = await saveSale()
  assert.equal(crateBill.customerId, accountId)
  assert.equal(crateBill.total, 40000)
  assert.equal((await call('customers.get', accountId)).balance, 44800)
  await openAccount()
  assert.equal(await page.getByRole('button', { name: 'WhatsApp reminder' }).count(), 0)

  await page.getByRole('button', { name: 'Record payment' }).click()
  await page.getByLabel('Amount received').fill('100')
  await page.getByRole('button', { name: 'Save payment' }).click()
  await page.getByText('Payment received', { exact: true }).waitFor()
  assert.equal(await page.locator('.customer-balance strong').innerText(), '₹348.00')
  assert.equal((await call('customers.get', accountId)).balance, 34800)
  await page.getByRole('button', { name: 'Edit customer' }).click()
  await page.getByLabel('Phone number').fill('9876543210')
  await page.getByRole('button', { name: 'Save customer' }).click()
  await page.getByRole('button', { name: 'WhatsApp reminder' }).waitFor()
  await page.locator('.customer-account table tbody tr').first().waitFor()
  await shot(page, '14-customer-account')

  // Cancelling the larger bill after repayment leaves ₹52 in the customer's favour.
  await page.keyboard.press('F4')
  await page.locator('.table tbody tr', { hasText: crateBill.billNo }).click()
  await page.getByRole('button', { name: 'Cancel bill' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel bill' }).click()
  await page.locator('.bill-detail .badge.out').waitFor()
  await openAccount()
  assert.equal(await page.locator('.customer-balance strong').innerText(), '₹52.00')
  assert.match(await page.locator('.customer-balance').innerText(), /in customer’s favour/)
  assert.equal(await page.getByRole('button', { name: 'WhatsApp reminder' }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Record payment' }).count(), 0)
  assert.deepEqual((await call('customers.history', accountId)).map((entry) => entry.amount), [-40000, -10000, 40000, 4800])

  await page.getByRole('button', { name: 'Add credit', exact: true }).click()
  await page.getByLabel('Amount to add').fill('60.50')
  await page.getByLabel('Note (optional)').fill('Loose tea and sugar')
  assert.match(await page.getByText('New balance due').innerText(), /₹8\.50/)
  await shot(page, '15-add-credit')
  await page.getByRole('button', { name: 'Save credit' }).click()
  await page.getByText('Loose tea and sugar', { exact: true }).waitFor()
  assert.equal(await page.locator('.customer-balance strong').innerText(), '₹8.50')
  assert.equal((await call('bills.last')).id, crateBill.id)
}
