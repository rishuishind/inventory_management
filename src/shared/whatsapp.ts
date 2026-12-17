// wa.me takes international digits. Assume India only for local numbers.
export function normalizeWhatsAppPhone(input: string): string | null {
  if (typeof input !== 'string') return null
  const number = input.trim().replace(/[ ()-]/g, '')
  if (/^[6-9]\d{9}$/.test(number)) return '91' + number
  if (/^0[6-9]\d{9}$/.test(number)) return '91' + number.slice(1)
  if (/^91[6-9]\d{9}$/.test(number)) return number
  const international = number.replace(/^(?:\+|00)/, '')
  if (international === number || !/^[1-9]\d{6,14}$/.test(international)) return null
  if (international.startsWith('91') && !/^91[6-9]\d{9}$/.test(international)) return null
  return international
}

export const phoneHint = 'Enter a 10-digit Indian mobile number, or use + and the country code.'
