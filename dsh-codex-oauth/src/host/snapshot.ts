import { AuthError } from './backend.ts'

export class Snapshot<T> {
  current?: { value: T; at: number }
  private pending?: Promise<T>
  private generation = 0
  private readonly maxAge: number

  constructor(maxAge: number) { this.maxAge = maxAge }

  clear() {
    this.generation++
    this.current = undefined
    this.pending = undefined
  }

  async load(fetchValue: () => Promise<T>): Promise<T> {
    if (this.current && Date.now() - this.current.at < this.maxAge) return this.current.value
    if (this.pending) return this.pending
    const generation = this.generation
    const task = fetchValue().then(value => {
      if (generation !== this.generation) throw new Error('Codex account changed')
      this.current = { value, at: Date.now() }
      return value
    }, error => {
      if (error instanceof AuthError) {
        if (generation === this.generation) this.clear()
        throw error
      }
      if (generation !== this.generation) throw new Error('Codex account changed')
      if (this.current) return this.current.value
      throw error
    })
    this.pending = task
    try { return await task }
    finally { if (this.pending === task) this.pending = undefined }
  }
}
