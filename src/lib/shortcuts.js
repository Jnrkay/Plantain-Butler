// The ready-made shortcuts people add from Set up smart logging. Shared from an iPhone as iCloud links,
// with an import question where the private link goes. While one is empty, the page shows the steps by hand.
export const READY = { texts: '', alerts: 'https://www.icloud.com/shortcuts/bb577ef09c154917828f35511fce37db' }
export const readyLink = (way, all = READY) => (/^https:\/\/www\.icloud\.com\/shortcuts\/[\w-]+$/.test(all[way] || '') ? all[way] : '')
