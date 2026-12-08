import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  // A toast still showing would come back in the next test's Toaster.
  toast.dismiss()
  // Each test starts in light mode with nothing saved, as a fresh browser does.
  delete document.documentElement.dataset.theme
  localStorage.clear()
})

// jsdom lacks a few browser APIs that Radix and cmdk use.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
