import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { check, DilError, MAX_DEPTH, MAX_CODE, MAX_ITEMS, validateProps } from './grammar.js'
import bootstrap from './bootstrap.js'

const engine = await newQuickJSWASMModuleFromVariant(variant)

function validateTree(tree) {
  let remaining = MAX_ITEMS
  function visit(node, svg, depth) {
    if (typeof node === 'string') return
    check(node && typeof node.type === 'string' && Array.isArray(node.children) && node.props &&
      typeof node.props === 'object' && !Array.isArray(node.props), 'Invalid component tree')
    check(depth <= MAX_DEPTH && --remaining >= 0, 'Component tree limit exceeded')
    validateProps(node.type, node.props, svg)
    for (const child of node.children) visit(child, svg || node.type === 'svg', depth + 1)
  }
  visit(tree, false, 0)
}

export class LocalRunner {
  #vm
  #controller
  #draw
  #commit
  #data
  #deadline = Infinity
  #snapshot

  constructor(program, data = {}) {
    this.#data = { theme: 'light', activeBreakpoints: [], isMobile: false, ...data }
    this.#vm = engine.newContext()
    const vm = this.#vm
    vm.runtime.setMemoryLimit(32 * 1024 * 1024)
    vm.runtime.setMaxStackSize(640 * 1024)
    vm.runtime.setInterruptHandler(() => performance.now() > this.#deadline)
    try {
      this.#controller = vm.unwrapResult(vm.evalCode(bootstrap, 'local-runtime.js'))
      this.#draw = vm.getProp(this.#controller, 'draw')
      this.#commit = vm.getProp(this.#controller, 'commit')
      this.#render({ code: program.code })
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  getSnapshot() {
    check(this.#vm, 'Runner is disposed')
    return this.#snapshot
  }

  dispatch(handle, value) {
    check(Number.isInteger(handle?.id), 'Expected a callback handle')
    return this.#render({ event: { id: handle.id, value } })
  }

  refresh(data) { return this.#render({ data: { ...this.#data, ...data } }) }

  #render({ code, event, data = this.#data }) {
    const vm = this.#vm
    check(vm, 'Runner is disposed')
    const input = JSON.stringify({ event, data: { now: Date.now(), ...data } })
    check(input.length <= MAX_CODE, 'Too much input data')
    const request = vm.newString(input)
    let component, result
    this.#deadline = performance.now() + 120
    try {
      // The guest has its own heap and global object. No host functions are injected.
      if (code != null) {
        const body = '((DIL, __dil) => { "use strict";\n' + code + '\n})'
        component = vm.unwrapResult(vm.evalCode(body, 'reply.js'))
      }
      result = vm.unwrapResult(vm.callFunction(this.#draw, this.#controller, request, component ?? vm.undefined))
      const serialized = vm.getString(result)
      check(serialized.length <= 4 * MAX_CODE, 'Component data exceeds 4 MiB')
      const { tree, interval } = JSON.parse(serialized)
      validateTree(tree)
      vm.unwrapResult(vm.callFunction(this.#commit, this.#controller)).dispose()
      this.#snapshot = { tree, interval }
      this.#data = data
    } catch (cause) {
      throw cause instanceof DilError ? cause : new DilError(cause.message || 'Reply execution failed')
    } finally {
      this.#deadline = Infinity
      result?.dispose()
      component?.dispose()
      request.dispose()
    }
    return this.#snapshot
  }

  dispose() {
    if (!this.#vm) return
    this.#commit?.dispose()
    this.#draw?.dispose()
    this.#controller?.dispose()
    this.#vm.dispose()
    this.#vm = null
    this.#snapshot = null
  }
}
