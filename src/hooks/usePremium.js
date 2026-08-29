import { useCallback, useSyncExternalStore } from 'react'

const PREMIUM_STORAGE_KEY = 'tft-premium-status'
const listeners = new Set()

function readStoredPremium() {
  return localStorage.getItem(PREMIUM_STORAGE_KEY) === 'true'
}

function subscribe(callback) {
  listeners.add(callback)
  window.addEventListener('storage', callback)
  return () => {
    listeners.delete(callback)
    window.removeEventListener('storage', callback)
  }
}

function writeStoredPremium(value) {
  localStorage.setItem(PREMIUM_STORAGE_KEY, String(value))
  listeners.forEach((callback) => callback())
}

/**
 * Single access point for premium/entitlement status. Backed by a localStorage
 * dev-toggle stub for now (no real payment) - swap this hook's internals for
 * real account/Stripe entitlement logic later without touching call sites.
 * Uses useSyncExternalStore so every component reading it stays in sync within
 * the same tab (not just across tabs, which is all a plain localStorage read gets you).
 */
export function usePremium() {
  const isPremium = useSyncExternalStore(subscribe, readStoredPremium)

  const setPremiumDevStub = useCallback((value) => {
    writeStoredPremium(value)
  }, [])

  return { isPremium, setPremiumDevStub }
}
