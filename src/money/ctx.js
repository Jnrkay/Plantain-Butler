import { createContext, useContext } from 'react'
export const MoneyCtx = createContext(null)
// What every money screen shares: m (balances), f (how to write amounts), act (change with undo),
// say (a short message), open/close (sheets) and go (move between screens)
export const useMoney = () => useContext(MoneyCtx)
