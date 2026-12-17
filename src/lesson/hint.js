// The command the current step asks for, shown in an empty shell instead of a generic placeholder.
import { create } from 'zustand'

export const useHint = create(() => ({ cmd: null }))
