/**
 * Canonical E.164 phone normalization, validation, and display utilities.
 * Shared across frontend forms and backend APIs (zero server-only imports).
 */

export interface CountryDialOption {
  code: string
  name: string
  dialCode: string
  placeholder: string
  sample: string
}

export const COUNTRY_DIAL_CODES: readonly CountryDialOption[] = [
  {
    code: "BD",
    name: "Bangladesh",
    dialCode: "+880",
    placeholder: "1712-345678",
    sample: "01712345678",
  },
  {
    code: "IN",
    name: "India",
    dialCode: "+91",
    placeholder: "98765 43210",
    sample: "+919876543210",
  },
  {
    code: "GB",
    name: "United Kingdom",
    dialCode: "+44",
    placeholder: "7700 900123",
    sample: "+447700900123",
  },
  {
    code: "US",
    name: "United States",
    dialCode: "+1",
    placeholder: "415 555 0132",
    sample: "+14155550132",
  },
  {
    code: "AE",
    name: "United Arab Emirates",
    dialCode: "+971",
    placeholder: "50 123 4567",
    sample: "+971501234567",
  },
  {
    code: "SA",
    name: "Saudi Arabia",
    dialCode: "+966",
    placeholder: "50 123 4567",
    sample: "+966501234567",
  },
  {
    code: "MY",
    name: "Malaysia",
    dialCode: "+60",
    placeholder: "12 345 6789",
    sample: "+60123456789",
  },
  {
    code: "SG",
    name: "Singapore",
    dialCode: "+65",
    placeholder: "8123 4567",
    sample: "+6581234567",
  },
  {
    code: "AU",
    name: "Australia",
    dialCode: "+61",
    placeholder: "412 345 678",
    sample: "+61412345678",
  },
  {
    code: "CA",
    name: "Canada",
    dialCode: "+1",
    placeholder: "416 555 0199",
    sample: "+14165550199",
  },
] as const

const BENGALI_TO_ASCII_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
}

const SYNTHETIC_MOBILE_EMAIL_SUFFIX = "@mobile.vittimul.local"

/** Converts Bengali Unicode numerals (০-৯) into ASCII digits (0-9). */
export function convertBengaliDigitsToAscii(raw: string): string {
  return raw.replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII_DIGITS[ch] ?? ch)
}

/**
 * Normalizes a phone string into canonical E.164 format (`+<country><subscriber>`).
 * Handles Bangladesh local/national formats cleanly:
 * - `01712345678`      -> `+8801712345678`
 * - `1712345678`       -> `+8801712345678` (BD operators 13..19)
 * - `8801712345678`    -> `+8801712345678`
 * - `+88001712345678`  -> `+8801712345678` (fixes common trunk-zero typo)
 * - `008801712345678`  -> `+8801712345678`
 * - `+44 7700 900123`  -> `+447700900123`
 */
export function normalizePhoneNumber(
  raw: string,
  defaultDialCode = "+880"
): string {
  const ascii = convertBengaliDigitsToAscii(raw).trim()
  if (!ascii) return ""

  // Strip common formatting separators (spaces, hyphens, dots, parentheses)
  let cleaned = ascii.replace(/[\s\-().]/g, "")

  // Replace leading international 00 prefix with +
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`
  }

  // Handle explicit Bangladesh variants first (regardless of defaultDialCode)
  if (/^\+88001[3-9]\d{8}$/.test(cleaned)) {
    return `+880${cleaned.slice(5)}`
  }
  if (/^88001[3-9]\d{8}$/.test(cleaned)) {
    return `+880${cleaned.slice(4)}`
  }
  if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
    return cleaned
  }
  if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`
  }
  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    return `+88${cleaned}`
  }

  // If already E.164 international format (`+[1-9]...`)
  if (cleaned.startsWith("+")) {
    return cleaned
  }

  // If using default BD dial code and user omitted leading 0 (10 digits starting with 1[3-9])
  if (defaultDialCode === "+880" && /^1[3-9]\d{8}$/.test(cleaned)) {
    return `+880${cleaned}`
  }

  // Generic local input combined with explicit non-BD dial code
  const dialDigits = defaultDialCode.replace(/\D/g, "")
  if (dialDigits && /^\d{6,14}$/.test(cleaned)) {
    const withoutTrunkZero = cleaned.replace(/^0+/, "")
    if (withoutTrunkZero.startsWith(dialDigits)) {
      return `+${withoutTrunkZero}`
    }
    return `+${dialDigits}${withoutTrunkZero}`
  }

  return cleaned
}

/**
 * Validates canonical E.164 format strictly:
 * - Must start with `+` followed by 8 to 15 digits (first digit 1-9).
 * - For Bangladesh (`+880`), strictly requires valid mobile operator (`+8801[3-9]\d{8}`).
 */
export function isValidE164Phone(phone: string): boolean {
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    return false
  }
  if (phone.startsWith("+880")) {
    return /^\+8801[3-9]\d{8}$/.test(phone)
  }
  return true
}

/** Masks a canonical phone number for privacy-safe UI messages and audit logs. */
export function maskPhoneNumber(phone: string): string {
  const normalized = normalizePhoneNumber(phone)
  if (normalized.length < 7) return "***"
  const prefix = normalized.startsWith("+880")
    ? `${normalized.slice(0, 4)} ${normalized.slice(4, 6)}`
    : normalized.slice(0, 4)
  const suffix = normalized.slice(-3)
  return `${prefix}•••••${suffix}`
}

/** Formats a canonical E.164 phone for human-friendly display. */
export function formatPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return ""
  const normalized = normalizePhoneNumber(phone)
  if (/^\+8801[3-9]\d{8}$/.test(normalized)) {
    return `+880 ${normalized.slice(4, 8)}-${normalized.slice(8)}`
  }
  return normalized
}

export function isSyntheticMobileEmail(email: string | null | undefined): boolean {
  if (!email) return false
  return email.toLowerCase().endsWith(SYNTHETIC_MOBILE_EMAIL_SUFFIX)
}

export function buildSyntheticMobileEmail(e164Phone: string): string {
  const digits = e164Phone.replace(/\D/g, "")
  return `mobile_${digits}${SYNTHETIC_MOBILE_EMAIL_SUFFIX}`
}
