export class SlotBusyError extends Error {
  constructor() {
    super('Slot pool is busy')
    this.name = 'SlotBusyError'
  }
}

// Runs at most `slots` jobs at once. Waiting is allowed only for jobs that ask for it,
// up to `queue` waiting jobs. Other jobs are rejected immediately with SlotBusyError.
export function createSlotPool({ slots, queue }: { slots: number; queue: number }) {
  let active = 0
  const waiting: Array<() => void> = []

  function release() {
    const next = waiting.shift()
    if (next) next()
    else active--
  }

  async function run<T>(job: () => Promise<T>, canWait = false): Promise<T> {
    if (active < slots) {
      active++
    } else {
      if (!canWait || waiting.length >= queue) throw new SlotBusyError()
      await new Promise<void>((resolve) => waiting.push(resolve))
    }
    try {
      return await job()
    } finally {
      release()
    }
  }

  return { run }
}
