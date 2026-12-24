import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSlotPool, SlotBusyError } from '../src/services/slot-pool.ts'

function gate() {
  let open!: () => void
  const promise = new Promise<void>((resolve) => { open = resolve })
  return { promise, open }
}

test('thumbnail requests waiting for a slot cannot block an admin upload pool', async () => {
  const thumbnails = createSlotPool({ slots: 1, queue: 4 })
  const uploads = createSlotPool({ slots: 1, queue: 0 })
  const hold = gate()
  const running = thumbnails.run(() => hold.promise, true)
  const waiting = thumbnails.run(async () => 'thumbnail', true)

  // The upload pool has its own slot, so it runs while thumbnails are busy.
  assert.equal(await uploads.run(async () => 'upload'), 'upload')

  hold.open()
  await running
  assert.equal(await waiting, 'thumbnail')
})

test('uploads are rejected when their pool is full instead of queueing behind thumbnails', async () => {
  const uploads = createSlotPool({ slots: 1, queue: 0 })
  const hold = gate()
  const running = uploads.run(() => hold.promise)

  await assert.rejects(uploads.run(async () => 'second'), SlotBusyError)

  hold.open()
  await running
})

test('a finished job releases its slot to the next waiting thumbnail', async () => {
  const thumbnails = createSlotPool({ slots: 1, queue: 1 })
  const order: string[] = []
  await Promise.all([
    thumbnails.run(async () => { order.push('first') }, true),
    thumbnails.run(async () => { order.push('second') }, true),
  ])
  assert.deepEqual(order, ['first', 'second'])
})

test('a thumbnail beyond the waiting queue is rejected', async () => {
  const thumbnails = createSlotPool({ slots: 1, queue: 1 })
  const hold = gate()
  const running = thumbnails.run(() => hold.promise, true)
  const queued = thumbnails.run(async () => 'queued', true)

  await assert.rejects(thumbnails.run(async () => 'overflow', true), SlotBusyError)

  hold.open()
  await running
  assert.equal(await queued, 'queued')
})
