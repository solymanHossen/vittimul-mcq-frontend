import { describe, it, expect } from "vitest"
import {
  buildSyntheticMobileEmail,
  convertBengaliDigitsToAscii,
  formatPhoneDisplay,
  isSyntheticMobileEmail,
  isValidE164Phone,
  maskPhoneNumber,
  normalizePhoneNumber,
} from "@/lib/phone"

describe("Canonical E.164 Phone Normalization & Validation", () => {
  it("normalizes all Bangladesh local, international, hyphenated, and Bengali numeral formats", () => {
    expect(normalizePhoneNumber("01712345678")).toBe("+8801712345678")
    expect(normalizePhoneNumber("1712345678")).toBe("+8801712345678")
    expect(normalizePhoneNumber("8801712345678")).toBe("+8801712345678")
    expect(normalizePhoneNumber("+8801712345678")).toBe("+8801712345678")
    expect(normalizePhoneNumber("+880 01712-345678")).toBe("+8801712345678")
    expect(normalizePhoneNumber("00880 1712 345 678")).toBe("+8801712345678")
    expect(normalizePhoneNumber("০১৭১২-৩৪৫৬৭৮")).toBe("+8801712345678")
    expect(normalizePhoneNumber("+৮৮০ ১৮১৯-০০১১১২")).toBe("+8801819001112")
  })

  it("normalizes and validates international E.164 numbers strictly", () => {
    expect(normalizePhoneNumber("+44 7700 900123")).toBe("+447700900123")
    expect(normalizePhoneNumber("001 (415) 555-0132")).toBe("+14155550132")
    expect(normalizePhoneNumber("98765 43210", "+91")).toBe("+919876543210")

    expect(isValidE164Phone("+8801712345678")).toBe(true)
    expect(isValidE164Phone("+8801912345678")).toBe(true)
    expect(isValidE164Phone("+447700900123")).toBe(true)
  })

  it("rejects invalid BD operator prefixes and malformed numbers", () => {
    expect(isValidE164Phone("+8801012345678")).toBe(false) // 010 invalid BD operator
    expect(isValidE164Phone("+8801212345678")).toBe(false) // 012 invalid BD operator
    expect(isValidE164Phone("+8801712345")).toBe(false) // too short
    expect(isValidE164Phone("01712345678")).toBe(false) // missing + E.164
    expect(isValidE164Phone("+0123456789")).toBe(false) // leading 0 country code
  })

  it("masks, formats, and identifies synthetic mobile emails safely", () => {
    expect(convertBengaliDigitsToAscii("০১৯৮৭৬")).toBe("019876")
    expect(maskPhoneNumber("+8801712345678")).toBe("+880 17•••••678")
    expect(formatPhoneDisplay("+8801712345678")).toBe("+880 1712-345678")

    const syn = buildSyntheticMobileEmail("+8801712345678")
    expect(syn).toBe("mobile_8801712345678@mobile.vittimul.local")
    expect(isSyntheticMobileEmail(syn)).toBe(true)
    expect(isSyntheticMobileEmail("student@vittimul.com")).toBe(false)
  })
})
