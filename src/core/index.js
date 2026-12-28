import { compile } from './compiler.js'
import { LocalRunner } from './runner.js'

export { compile, previewSource } from './compiler.js'
export { LocalRunner } from './runner.js'
export { DilError } from './grammar.js'

export function createSession(source, environment) {
  const runner = new LocalRunner(compile(source), environment)
  return {
    snapshot: () => runner.getSnapshot(),
    dispatch: (handle, value) => runner.dispatch(handle, value),
    refresh: data => runner.refresh(data),
    dispose: () => runner.dispose(),
  }
}
