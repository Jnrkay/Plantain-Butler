// Everything the app can do, each with a way straight to it. Only list what is really here.
import { useState } from 'react'
import { potCats } from '../lib/money'
import { Icon } from '../components/ui'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Sec, Tx } from './parts'

const LIST = [
  ['Your money', [
    ['wallet', 'One total', 'Every wallet added up. Tap the number to see what you have spent this month instead.', 'home'],
    ['wallet', 'Wallets', 'Bank, mobile money, cash, savings or anything else. Add as many as you have.', 'wallets'],
    ['swap', 'Any currency', 'Each wallet keeps its own currency. Your total is converted to the one you pick.', 'wallets'],
    ['swap', 'Move money', 'Between pots, between wallets, or between Household and Personal.', 'move'],
    ['file', 'Import history', 'Bring in old payments from another app, a bank or mobile money statement, or a photo of a notebook. Your balances stay the same.', 'import'],
    ['chart@18', 'Money in and out', 'A chart for this month, a year or all time. Drag along it to see each point.', 'report'],
    ['eye', 'Hide amounts', 'Tap the eye at the top before someone looks over your shoulder.', 'home'],
    ['find', 'Search', 'Find any payment by name, shop, pot or amount.', 'search'],
  ]],
  ['Pots', [
    ['plus', 'Your own pots', 'Make one for anything, with an amount for each month.', 'newPot'],
    ['bills', 'Three types', 'Bills tracks what is due. Spending tracks what you spend. Savings grows towards a goal.', 'newPot'],
    ['save', 'Savings and goals', 'Set a goal, and see where the money sits, like treasury bills, a mutual fund or susu.', 'save'],
    ['box@18', 'Stock', 'See what you have at home, and what is running low.', 'inventory'],
    ['cart@18', 'Shopping list', 'Written from what is low, with a cost based on the last prices you paid. Tick as you shop, then log it all as bought.', 'shopping'],
    ['chart@18', 'Insights', 'Whether you are on pace, where the money goes and what got more expensive.', 'analytics'],
    ['ok', 'Sorting', 'When a name keeps coming up with no category, the pot asks you once and puts it on all of them.', 'spend'],
    ['tune', 'Join pots', 'Fold one pot into another, and everything in it moves too. Pick "Merge into" under the dots inside a pot.', 'tune'],
  ]],
  ['Bills', [
    ['cal', 'Calendar', 'Bills due and money spent, day by day.', 'up'],
    ['bell', 'Reminders', 'A pot turns amber one, three or seven days before a bill. You choose in Settings.', 'settings'],
    ['wallet', 'Short warnings', 'If a pot cannot cover a bill, you see how much is missing and can top it up.', 'up'],
    ['cal', 'Repeats', 'Monthly, yearly or once. Mark one paid and the next is set for you.', 'newBill'],
    ['ok', 'Spots what is regular', 'Pay the same thing three months running and it offers to make it a bill.', 'up'],
  ]],
  ['Adding payments', [
    ['plus', 'Quick entry', 'Type "fuel 400" and it fills in the amount and picks the pot.', 'add'],
    ['cam', 'Scan a receipt', 'Take a photo instead of typing.', 'receipt'],
    ['paste', 'Paste a text', 'Copy a payment text and it reads the amount.', 'paste'],
    ['inbox', 'Smart logging', 'On iPhone, payments from your bank texts and apps can come in by themselves and wait in Review.', 'texts'],
    ['ok', 'Review', 'Check what came in, then confirm it with one tap. For regular ones, you can ask it to always confirm.', 'review'],
    ['pen', 'Fix anything', 'Open any payment to change its pot or category, or delete it. Undo is there if you slip.', 'spend'],
    ['receipt@18', 'One-offs', 'Mark a rare cost so it does not throw off your usual spending.', 'spend'],
  ]],
  ['Your butlers', [
    ['chat', 'Ask anything', 'What is left, what is due, where you can cut back.', 'butler'],
    ['chat', 'One in every pot', 'Each pot has a butler that only looks after that pot, with chats of its own.', 'potButler'],
    ['ok', 'Get things done', 'It can log payments, change what a pot gets each month, add to your list and update your stock. Every change has an Undo.', 'butler'],
    ['cam', 'Photos and files', 'Send a receipt, a photo of your fridge, a video or a PDF.', 'butler'],
    ['memory@18', 'It remembers', 'Paydays, brands, sizes. See everything it knows and delete what you like.', 'memories'],
    ['pen', 'Name them', 'Give each butler a name of its own.', 'names'],
    ['history@18', 'Past chats', 'Every chat is saved. Only you can see yours.', 'chats'],
  ]],
  ['Together', [
    ['home', 'Household', 'One shared picture for the people you live with.', 'settings'],
    ['lock', 'Personal', 'A separate account that only you can see.', 'settings'],
    ['family', 'Invite someone', 'Send them a link. They see everything in Household and nothing in Personal.', 'invite'],
  ]],
  ['Safe and saved', [
    ['ok', 'Works offline', 'What you log is kept on your phone, and saved to your account when you are back online.', ''],
    ['in', 'Backup', 'Save a file with everything in your account. You will find it in Settings.', 'settings'],
    ['chat', 'AI is your choice', 'Turn it off and nothing is sent to it. The rest still works.', 'claude'],
  ]],
]
const NEEDS = { inventory: 1, shopping: 1, receipt: 1, analytics: 0 }

export default function Features() {
  const { m, go, open, openPot, openSheet, setView, setSpent } = useMoney(), [only, setOnly] = useState('')
  const sup = m.supplies, own = m.pots.find((p) => p.kind !== 'supplies' && p.kind !== 'other' && potCats(p)), spending = m.pots.find((p) => p.kind !== 'supplies' && p.month.length) || m.pots.find((p) => p.kind !== 'supplies') || m.pots[0], saving = m.pots.find((p) => p.kind === 'save')
  const to = {
    home: () => { setView('pots'); setSpent(false); go({ tab: 'home' }) },
    report: () => { go({ tab: 'home' }); setTimeout(() => window.scrollTo(0, document.documentElement.scrollHeight), 60) },
    move: () => open('money', { mode: 'move' }), add: () => open('money', { mode: 'out' }), newPot: () => open('newPot'), newBill: () => open('billForm'), paste: () => open('paste'), claude: () => open('claude'), names: () => open('names'), import: () => open('import'), potButler: () => go({ pot: spending.id, tab: 'butler' }),
    save: () => (saving ? go({ pot: saving.id }) : open('newPot', { type: 'save' })), tune: () => open('tune', { id: own?.id }), spend: () => go({ pot: spending.id, tab: 'spend' }),
    inventory: () => openPot(sup.id, 'inventory'), shopping: () => openPot(sup.id, 'shopping'), analytics: () => (sup ? openPot(sup.id, 'analytics') : go({ pot: spending.id, tab: 'insights' })),
    up: () => go({ tab: 'up' }), review: () => go({ tab: 'review' }), butler: () => go({ tab: 'butler' }), receipt: () => openSheet('receipt'), memories: () => openSheet('memories'), chats: () => openSheet('chats'), invite: () => openSheet('household'),
  }
  // A Personal account has no House supplies, so what lives there is left out
  const here = ([, , , k]) => (sup || !NEEDS[k]) && (k !== 'tune' || own)
  return (
    <>
      <div className="top"><button type="button" className="sq" style={{ marginLeft: -17 }} onClick={() => go({ page: 'settings' })} aria-label="Back"><Ic k="back" /></button></div>
      <h2>Everything it can do</h2><p className="lead">Tap one to go straight to it.</p>
      <div className="cr fcr">{['', ...LIST.map((x) => x[0])].map((g) => <button type="button" key={g} className={only === g ? 'on' : ''} aria-pressed={only === g} onClick={() => setOnly(g)}><Tx>{g || 'All'}</Tx></button>)}</div>
      {LIST.filter((x) => !only || x[0] === only).map(([g, l]) => (
        <div key={g}><Sec title={g} /><div className="rows">{l.filter(here).map(([i, t, x, k]) => {
          const inner = <>{i.includes('@') ? <Icon name={i} color="currentColor" style={{ width: 20, justifyContent: 'center', marginTop: 2 }} /> : <Ic k={i} s={20} />}<span className="g"><b>{t}</b><em>{x}</em></span></>
          return k ? <button type="button" key={t} className="r fr" onClick={to[k] || (() => go({ page: k }))}>{inner}<Ic k="next" s={18} /></button> : <div key={t} className="r fr">{inner}</div>
        })}</div></div>
      ))}
    </>
  )
}
