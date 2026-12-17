// Whether this browser has seen the lesson-screen tour.
const SEEN = 'ev-tour-seen'
export const tourSeen = () => { try { return localStorage.getItem(SEEN) === '1' } catch { return true } }
export const markSeen = () => { try { localStorage.setItem(SEEN, '1') } catch { /* private mode: it shows again next time */ } }
