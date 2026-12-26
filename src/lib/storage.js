// Storage abstraction — currently localStorage, can be swapped for a DB client later
import { unpackRow } from './history.js'

const KEYS = {
  profile: 'pb-profile',
  transactions: 'pb-transactions',
  inventory: 'pb-inventory',
  budgets: 'pb-budgets',
  shoppingList: 'pb-shopping-list',
  wallets: 'pb-wallets',
  pots: 'pb-pots',
  entries: 'pb-entries',
  bills: 'pb-bills',
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    console.error('Storage save error:', e)
  }
}

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function remove(key) {
  try {
    localStorage.removeItem(key)
  } catch (e) {
    console.error('Storage remove error:', e)
  }
}

export function exportAllData(account = 'household') {
  const data = {}
  for (const [name, key] of Object.entries(KEYS)) {
    const raw = localStorage.getItem(account === 'personal' ? `me:${key}` : key)
    if (raw) data[name] = JSON.parse(raw)
  }
  const old = localStorage.getItem(account === 'personal' ? 'me:pb-history' : 'pb-history')
  if (old) data.entries = [...(data.entries || []), ...JSON.parse(old).map(unpackRow)]
  data._exportedAt = new Date().toISOString()
  data._version = 1
  return data
}

export function importData(data) {
  if (!data || typeof data !== 'object') throw new Error('Invalid data')
  for (const [name, key] of Object.entries(KEYS)) {
    if (data[name] !== undefined) {
      localStorage.setItem(key, JSON.stringify(data[name]))
    }
  }
}

export { KEYS }
