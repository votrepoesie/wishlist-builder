"use client"

import { useCallback, useSyncExternalStore } from "react"

// Gifter's claim tokens live on their device. A token proves "this claim is
// mine" so they can release it or mark it bought later.
const CLAIMS_KEY = "wishlist:claims"
const NAME_KEY = "wishlist:name"
const EVENT = "wishlist-storage"

type Tokens = Record<string, string>

function read(): string {
  try {
    return localStorage.getItem(CLAIMS_KEY) ?? "{}"
  } catch {
    return "{}"
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb)
  window.addEventListener(EVENT, cb)
  return () => {
    window.removeEventListener("storage", cb)
    window.removeEventListener(EVENT, cb)
  }
}

function parse(raw: string): Tokens {
  try {
    return JSON.parse(raw) as Tokens
  } catch {
    return {}
  }
}

function write(tokens: Tokens) {
  try {
    localStorage.setItem(CLAIMS_KEY, JSON.stringify(tokens))
  } catch {}
  window.dispatchEvent(new Event(EVENT))
}

export function useClaimTokens() {
  const raw = useSyncExternalStore(subscribe, read, () => "{}")
  const tokens = parse(raw)

  const save = useCallback((claimId: string, token: string) => {
    write({ ...parse(read()), [claimId]: token })
  }, [])

  const forget = useCallback((claimId: string) => {
    const next = parse(read())
    delete next[claimId]
    write(next)
  }, [])

  return { tokens, save, forget }
}

export function getSavedName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? ""
  } catch {
    return ""
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name)
  } catch {}
}
