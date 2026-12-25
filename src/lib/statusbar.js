// The strip behind the clock. iOS paints it by copying the colour of the solid bar pinned to the
// top edge of the page, and holds on to that colour until the bar itself is a new element.
// So changing colour means swapping the bar for a fresh copy.
export function statusBar(dark) {
  const h = document.documentElement
  if (dark !== undefined) {
    h.classList.toggle('pb-dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1816' : '#eeefe0') // iOS before 26
  }
  const bar = document.querySelector('.pb-statusbar')
  bar?.replaceWith(bar.cloneNode(true))
}
