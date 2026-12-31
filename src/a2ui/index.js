import { attach } from '../core/session.js'
import { project } from './project.js'

const catalogId = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'
const same = (a, b) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))

function create(surfaceId, frame) {
  return {
    version: '1.0',
    createSurface: {
      surfaceId, catalogId, components: frame.components,
      dataModel: { inputs: structuredClone(frame.inputs), values: structuredClone(frame.values) },
    },
  }
}

const remove = surfaceId => ({ version: '1.0', deleteSurface: { surfaceId } })

function changes(surfaceId, before, after, submitted) {
  // updateComponents merges definitions. A removed component would still be
  // present and unreachable in a strict reader. Replace only that surface.
  const structureChanged = !same(before.components, after.components)
  if (structureChanged) {
    const next = new Set(after.components.map(c => c.id))
    if (before.components.some(c => !next.has(c.id))) return [remove(surfaceId), create(surfaceId, after)]
  }
  const messages = []
  function patch(path, value) {
    messages.push({ version: '1.0', updateDataModel: { surfaceId, path, value } })
  }
  // Bind computed text and images separately. Sliding one value should leave
  // the control and its focus in place, even on a slow transport.
  for (const [key, value] of Object.entries(after.inputs)) {
    if (!same(value, submitted[key] ?? before.inputs[key])) patch('/inputs/' + key, value)
  }
  for (const [key, value] of Object.entries(after.values)) {
    if (!same(value, before.values[key])) patch('/values/' + key, value)
  }
  if (structureChanged) {
    messages.push({ version: '1.0', updateComponents: { surfaceId, components: after.components } })
  }
  return messages
}

export function createA2UI(source, { surfaceId, theme = 'light', images = true, live = false, onDraft }) {
  if (!surfaceId) throw new Error('Expected a surface id')
  const { session, release } = attach(source, { theme })
  const options = { theme, images, live, onDraft }
  let frame
  function draw(snapshot) {
    frame = project(snapshot.tree, options, frame)
  }
  try {
    draw(session.snapshot())
  } catch (error) {
    release?.()
    throw error
  }

  function apply(inputs, action) {
    if (!frame) throw new Error('Surface is closed')
    const before = frame
    // A submission can edit several controls. Diff against the frame the
    // reader saw, but always dispatch with the latest callback handle.
    for (const [id, original] of Object.entries(before.inputs)) {
      if (!Object.hasOwn(inputs, id) || same(original, inputs[id])) continue
      const control = frame.controls.get(id)
      if (!control) continue
      const value = control.read(inputs[id])
      if (value !== undefined) draw(session.dispatch(control.handle, value))
    }
    if (action) {
      const latest = frame.actions.get(action.sourceComponentId)
      if (latest?.name === action.name) {
        if (action.name === 'press') draw(session.dispatch(latest.callback))
        if (action.name === 'draft') onDraft(latest.callback)
      }
    }
    return changes(surfaceId, before, frame, inputs)
  }

  return {
    initial: create(surfaceId, frame),
    update(inputs) { return apply(inputs) },
    handle({ version, action }) {
      const button = frame?.actions.get(action?.sourceComponentId)
      if (!button || version !== '1.0' || action.surfaceId !== surfaceId || button.name !== action.name) {
        throw new Error('Unknown A2UI action for this surface')
      }
      return apply(action.context?.inputs ?? {}, action)
    },
    dispose() {
      release?.()
      frame = undefined
      return remove(surfaceId)
    },
  }
}
