import { compile } from './compiler.js'
import { LocalRunner } from './runner.js'

export function createSession(source, environment) {
  const runner = new LocalRunner(compile(source), environment)
  return {
    source,
    snapshot: () => runner.getSnapshot(),
    dispatch: (handle, value) => runner.dispatch(handle, value),
    refresh: data => runner.refresh(data),
    dispose: () => runner.dispose(),
  }
}

// A host can move a live session between views. Only a view that compiled
// its own source owns the VM. Recompute layout before binding any callbacks.
export function attach(source, environment) {
  if (typeof source === 'string') {
    const session = createSession(source, environment)
    return { session, release: session.dispose }
  }
  source.refresh({ isMobile: false, activeBreakpoints: [], ...environment })
  return { session: source }
}
