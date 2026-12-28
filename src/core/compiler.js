import { Parser } from 'acorn'
import jsx from 'acorn-jsx'
import { generate } from 'astring'
import { lower, moduleFor } from './ast.js'
import { check, DilError, MAX_CODE, MAX_DEPTH, MAX_SOURCE } from './grammar.js'
import { prepare } from './program.js'

const parser = Parser.extend(jsx())
const syntax = { ecmaVersion: 2022, allowReturnOutsideFunction: true, locations: true }

// Keep complete children, even when the stream stops inside the next attribute.
// Acorn distinguishes JSX from strings, comments and comparisons. Treat a JS
// expression as one child, including any JSX nested in a map or conditional.
export function previewSource(source) {
  if (source.length > MAX_SOURCE) return null
  const parents = []
  let braces = 0, parens = 0, tag = null, last = null
  try {
    for (const { type, value, start, end } of parser.tokenizer(source, syntax)) {
      const token = type.label
      if (token === '{' || token === '${') braces++
      if (token === '}') braces--
      if (braces) continue
      if (token === '(') parens++
      if (token === ')') parens--
      if (token === 'jsxTagStart') tag = { name: '', closing: source[end] === '/' }
      if (token === 'jsxName' && tag && !tag.name) tag.name = value
      if (token === 'jsxTagEnd') {
        const { name, closing } = tag
        tag = null
        if (closing) {
          if (parents.pop() !== name) return null
        } else if (source[start - 1] !== '/') {
          if (parents.length >= MAX_DEPTH) return null
          parents.push(name)
          continue
        }
      } else if (token !== '}' || tag !== null || !parents.length) continue
      last = { end, depth: parents.length, parens }
    }
  } catch (error) {
    // A quoted attribute, comment or JSX text can span several deltas.
    if (!(error instanceof SyntaxError)) throw error
  }
  if (!last || last.parens < 0 || last.parens > MAX_DEPTH) return null
  const suffix = parents.slice(0, last.depth).reverse().map(name => '</' + name + '>').join('')
  return source.slice(0, last.end) + suffix + ')'.repeat(last.parens)
}

// The host owns Markdown and identifies the fence. Only its contents enter
// the JSX compiler, so ordinary braces, code samples and prose stay literal.
export function compile(source) {
  check(typeof source === 'string' && source.length <= MAX_SOURCE, `Expected at most ${MAX_SOURCE} source characters`)
  try {
    const { body } = parser.parse(source, syntax)
    const last = body.pop()
    const root = last?.type === 'ReturnStatement' ? last.argument : last?.expression
    check(root && ['JSXElement', 'JSXFragment'].includes(root.type),
      'End the block with a JSX element or return <...>', last)
    for (const statement of body) {
      check(statement.type !== 'ReturnStatement', 'Use one final return', statement)
    }
    const program = moduleFor(body.map(statement => lower(statement)), [lower(root)])
    prepare(program)
    const code = generate(program)
    check(code.length <= MAX_CODE, 'Compiled program is too large')
    return { code }
  } catch (cause) {
    if (cause instanceof DilError) throw cause
    throw new DilError(cause.message.replace(/ \(\d+:\d+\)$/, ''), cause)
  }
}
