import { aliases, check, DilError, hooks, MAX_DEPTH } from './grammar.js'

const id = name => ({ type: 'Identifier', name })
const lit = value => ({ type: 'Literal', value })
const object = fields => ({
  type: 'ObjectExpression',
  properties: Object.entries(fields).map(([key, value]) => value.type === 'SpreadElement' ? value : ({
    type: 'Property', kind: 'init', key: lit(key), value, computed: false, method: false, shorthand: false,
  })),
})
const member = (target, method) => ({
  type: 'MemberExpression', object: id(target), property: id(method), computed: false,
})
const call = (target, method, args) => ({
  type: 'CallExpression', callee: member(target, method), arguments: args,
})

function element(name, attrs = {}, children = [], origin) {
  if (name == null) return { type: 'ArrayExpression', elements: children }
  check(/^[a-zA-Z][\w-]*$/.test(name), 'Expected a primitive or a named component', origin)
  const tag = /^[A-Z]/.test(name) ? id(name) : lit(aliases.get(name) ?? name)
  const node = call('__dil', 'jsx', [tag, object(attrs), ...children])
  node.position = tag.position = origin?.position
  node.loc = tag.loc = origin?.loc
  return node
}

export function moduleFor(declarations, children) {
  const root = element('col', { gap: lit(3) }, children)
  const component = {
    type: 'ArrowFunctionExpression', params: [], expression: false,
    body: { type: 'BlockStatement', body: [...declarations, { type: 'ReturnStatement', argument: root }] },
  }
  const expression = call('DIL', 'render', [call('__dil', 'jsx', [component, object({})])])
  return { type: 'Program', sourceType: 'script', body: [{ type: 'ExpressionStatement', expression }] }
}

function addProp(attrs, name, value, origin) {
  check(typeof name === 'string' && name !== '__proto__' && !Object.hasOwn(attrs, name),
    `Invalid or duplicate attribute ${name}`, origin)
  attrs[name] = value
}

function spread(attrs, value) {
  attrs['...' + Object.keys(attrs).length] = { type: 'SpreadElement', argument: value }
}

// JSX can also occur inside a map, a conditional, or a function declaration.
function lowerJsx(node, depth) {
  const opening = node.openingElement
  const props = Object.create(null)
  if (opening) {
    check(opening.name.type === 'JSXIdentifier', 'Use a primitive or a named component', opening)
    for (const attr of opening.attributes) {
      if (attr.type === 'JSXSpreadAttribute') {
        spread(props, lower(attr.argument, depth + 1))
        continue
      }
      check(attr.name.type === 'JSXIdentifier', 'Use named attributes', attr)
      const value = attr.value
      addProp(props, attr.name.name, value == null ? lit(true)
        : value.type === 'Literal' ? lit(value.value) : lower(value.expression, depth + 1), attr)
    }
  }
  const children = []
  for (const child of node.children) {
    if (child.type === 'JSXText') {
      const text = child.value.replace(/^\s*\n\s*|\s*\n\s*$/g, '').replace(/\s*\n\s*/g, ' ')
      if (text) children.push(lit(text))
    } else if (child.type === 'JSXExpressionContainer') {
      if (child.expression.type !== 'JSXEmptyExpression') children.push(lower(child.expression, depth + 1))
    } else {
      children.push(lower(child, depth + 1))
    }
  }
  return element(opening?.name.name, props, children, node)
}

export function lower(node, depth = 0) {
  if (!node || !node.type) throw new DilError('Missing expression', node)
  check(depth <= MAX_DEPTH, 'Expression nesting limit exceeded', node)
  if (node.type === 'JSXElement' || node.type === 'JSXFragment') return lowerJsx(node, depth)
  if (node.type === 'Identifier') check(!['DIL', '__dil'].includes(node.name), `Reserved name ${node.name}`, node)
  if (node.type === 'Literal') delete node.raw
  if (node.type === 'VariableDeclarator' && node.init?.callee?.name === 'useState' &&
      node.id.type === 'ArrayPattern' && node.id.elements[0]?.type === 'Identifier' && node.init.arguments.length === 1) {
    node.init.arguments.push(object({ key: lit(node.id.elements[0].name) }))
  }
  for (const key of Object.keys(node)) {
    if (key === 'comments') continue
    const field = node[key]
    if (Array.isArray(field)) {
      node[key] = field.map(item => item?.type ? lower(item, depth + 1) : item)
    } else if (field?.type) {
      node[key] = lower(field, depth + 1)
    }
  }
  if (node.type === 'CallExpression' && hooks.has(node.callee.name)) {
    node.callee = member('DIL', node.callee.name)
  }
  return node
}
