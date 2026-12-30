import type { Engine } from '../contract/engine'
import type { Ui, UiActions } from '../contract/ui'
import type { Store } from '../state/store'

export function createUi(_root: HTMLElement, _store: Store, _engine: Engine, _actions: UiActions): Ui {
  throw new Error('Not built yet')
}
