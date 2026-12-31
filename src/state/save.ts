import type { Snapshot, Store } from './store'

const DATABASE = 'student-helper'
const TABLE = 'saves'
const KEY = 'current'

interface Save {
  version: 1
  revision: string
  snapshot: Snapshot
}

export interface SaveEvents {
  onFail(): void
  /** Another tab saved first, so this one is out of date. */
  onStale(): void
}

/** Keeps the store in this browser. IndexedDB, because course files can outgrow localStorage. */
export class SaveFile {
  private revision: string | null = null
  private queue: Promise<void> = Promise.resolve()
  private waiting = false
  private stopped = false

  private constructor(private readonly database: IDBDatabase) {}

  static async open(): Promise<SaveFile> {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE)
    return new SaveFile(await settle(request))
  }

  /** False when there is nothing to load, or it was saved by a version this one cannot read. */
  async load(store: Store): Promise<boolean> {
    const save = await this.read()
    this.revision = save?.revision ?? null
    if (save?.version !== 1) return false
    store.restore(save.snapshot)
    return store.courses.length > 0
  }

  follow(store: Store, events: SaveEvents): void {
    const save = (): void => {
      if (this.waiting || this.stopped) return
      this.waiting = true
      // One write covers every change made in the same moment.
      queueMicrotask(() => {
        this.waiting = false
        this.queue = this.queue.then(() => this.write(store.snapshot())).then((saved) => {
          if (!saved) this.stale(events)
        }, (error: unknown) => {
          console.error(error)
          events.onFail()
        })
      })
    }
    store.subscribe(save)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || this.stopped) return
      this.queue = this.queue.then(async () => {
        if (((await this.read())?.revision ?? null) !== this.revision) this.stale(events)
      }).catch((error: unknown) => console.error(error))
    })
  }

  /** Resolves once every change so far is on disk. */
  async settled(): Promise<void> {
    await Promise.resolve()
    await this.queue
  }

  async clear(): Promise<void> {
    this.stopped = true
    await this.queue
    const change = this.database.transaction(TABLE, 'readwrite')
    change.objectStore(TABLE).delete(KEY)
    await finish(change)
  }

  /** Overwrites the save, whatever this tab or another one holds. The page must reload afterwards. */
  async replace(snapshot: Snapshot): Promise<void> {
    this.stopped = true
    try {
      await this.queue
      const change = this.database.transaction(TABLE, 'readwrite')
      change.objectStore(TABLE).put({ version: 1, revision: crypto.randomUUID(), snapshot } satisfies Save, KEY)
      await finish(change)
    } catch (error) {
      this.stopped = false
      throw error
    }
  }

  private stale(events: SaveEvents): void {
    if (this.stopped) return
    this.stopped = true
    events.onStale()
  }

  private async read(): Promise<Save | undefined> {
    return settle(this.database.transaction(TABLE).objectStore(TABLE).get(KEY) as IDBRequest<Save | undefined>)
  }

  /** Returns false, and writes nothing, when another tab has saved since. */
  private async write(snapshot: Snapshot): Promise<boolean> {
    if (this.stopped) return true
    const change = this.database.transaction(TABLE, 'readwrite')
    const table = change.objectStore(TABLE)
    const current = await settle(table.get(KEY) as IDBRequest<Save | undefined>)
    if ((current?.revision ?? null) !== this.revision) return false
    const revision = crypto.randomUUID()
    table.put({ version: 1, revision, snapshot } satisfies Save, KEY)
    await finish(change)
    this.revision = revision
    return true
  }
}

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function finish(change: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    change.oncomplete = () => resolve()
    change.onabort = change.onerror = () => reject(change.error)
  })
}
