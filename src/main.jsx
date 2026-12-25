import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'
import { takeInvite } from './lib/invite'
import { takeGoogle } from './lib/google'

takeInvite()
takeGoogle()

// iOS Safari only applies :active (our press feedback) when a touch listener exists
document.addEventListener('touchstart', () => {}, { passive: true })

// The part of the screen you can actually see. When the iOS keyboard opens it shrinks and
// pans the screen; sheets and the status-bar strip follow it instead of sliding under the bar.
const vv = window.visualViewport
const syncViewport = () => {
  const r = document.documentElement.style
  r.setProperty('--vvh', `${vv ? vv.height : window.innerHeight}px`)
  // How far iOS has slid the app up to make room for the keyboard (0 when it hasn't)
  r.setProperty('--vvt', `${vv ? Math.max(0, Math.round(vv.offsetTop)) : 0}px`)
  document.documentElement.classList.toggle('pb-keyboard', !!vv && window.innerHeight - vv.height > 120)
}
// If iOS still scrolls the (pinned) page while a sheet is open, put it straight back
const keepPinned = () => {
  syncViewport()
  if (document.documentElement.classList.contains('pb-locked') && window.scrollY !== 0) window.scrollTo(0, 0)
}
vv?.addEventListener('resize', keepPinned)
vv?.addEventListener('scroll', keepPinned)
window.addEventListener('scroll', () => { if (document.documentElement.classList.contains('pb-locked') && window.scrollY !== 0) window.scrollTo(0, 0) }, { passive: true })
window.addEventListener('resize', syncViewport)
syncViewport()

// Once the keyboard has settled, keep the field you're typing in visible inside its sheet
document.addEventListener('focusin', (e) => {
  const el = e.target
  if (!(el instanceof HTMLElement) || !el.matches('input, textarea, select') || !el.closest('[role="dialog"]')) return
  setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320)
})

// Typing on a phone: iOS doesn't always report the keyboard through the viewport size, so also
// treat "a text field has focus on a touch screen" as the keyboard being up.
const touch = matchMedia('(pointer: coarse)').matches
const isTextField = (el) => el instanceof HTMLElement && (el.matches('textarea, [contenteditable="true"]') ||
  (el.matches('input') && !/^(checkbox|radio|button|submit|range|color|file|date|time|month|week)$/i.test(el.type)))
const syncTyping = () => {
  const on = touch && isTextField(document.activeElement)
  document.documentElement.classList.toggle('pb-typing', on)
  if (on && document.activeElement.closest('.pb-chat')) window.scrollTo(0, 0)
}
document.addEventListener('focusin', syncTyping)
document.addEventListener('focusout', () => setTimeout(syncTyping, 50))

// Show the soft fade under the status bar only once the page has scrolled
let ticking = false
window.addEventListener('scroll', () => {
  if (ticking) return
  ticking = true
  requestAnimationFrame(() => { document.documentElement.classList.toggle('pb-scrolled', window.scrollY > 4); ticking = false })
}, { passive: true })

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
