const KEY = 'internals-done'
export const getCompleted = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
export const markComplete = (id) => {
  const done = getCompleted()
  if (!done.includes(id)) localStorage.setItem(KEY, JSON.stringify([...done, id]))
}
