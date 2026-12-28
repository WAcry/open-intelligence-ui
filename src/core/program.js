import { analyze } from 'eslint-scope'
import { check, isSvgShape, MAX_DEPTH, validateProps } from './grammar.js'

const globals = new Set([
  'DIL', '__dil', 'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'JSON',
  'Map', 'Set', 'Date', 'RegExp', 'Error', 'RangeError', 'TypeError', 'BigInt',
  'parseFloat', 'parseInt', 'isNaN', 'isFinite', 'Infinity', 'NaN', 'undefined',
])
const forbidden = new Set(['ImportExpression', 'MetaProperty', 'WithStatement', 'DebuggerStatement',
  'AwaitExpression', 'YieldExpression', 'ThisExpression'])

function walk(node, inSvg, depth) {
  if (!node?.type) return
  check(depth < MAX_DEPTH + 20, 'Compiled program is nested too deeply', node)
  check(!forbidden.has(node.type) && !node.async && !node.generator,
    'Only synchronous, self-contained JavaScript is supported', node)
  // eslint-scope needs ranges for references in default parameter expressions.
  node.range ??= [node.start ?? 0, node.end ?? Number.MAX_SAFE_INTEGER]
  if (node.type === 'CallExpression' && node.callee.object?.name === '__dil') {
    const [tag, attrs, ...children] = node.arguments
    if (tag.type === 'Literal') {
      const name = tag.value
      const props = Object.create(null)
      for (const prop of attrs.properties) {
        if (prop.type === 'SpreadElement') continue
        props[prop.key.value] = prop.value.type === 'Literal' ? prop.value.value : undefined
      }
      const svgShape = inSvg || isSvgShape(name, props)
      validateProps(name, props, svgShape, node)
      walk(attrs, false, depth + 1)
      for (const child of children) walk(child, svgShape || name === 'svg', depth + 1)
      return
    }
  }
  for (const field of Object.values(node)) {
    if (Array.isArray(field)) {
      for (const part of field) if (part?.type) walk(part, inSvg, depth + 1)
    } else if (field?.type) walk(field, inSvg, depth + 1)
  }
}

export function prepare(program) {
  walk(program, false, 0)
  const scopes = analyze(program, { ecmaVersion: 2022, sourceType: 'script', impliedStrict: true, ignoreEval: true })
  for (const ref of scopes.globalScope.through) {
    const { identifier } = ref
    check(globals.has(identifier.name) && !ref.isWrite(), `Unknown offline name ${identifier.name}`, identifier)
  }
}
