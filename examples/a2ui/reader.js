import '@a2ui/lit'
import { MessageProcessor, basicCatalog, injectBasicCatalogStyles } from '@a2ui/web_core/v1_0'
import { createA2UI } from 'open-intelligence-ui/a2ui'

injectBasicCatalogStyles()

// Everything above the processor boundary can also run in a separate process.
// The only messages crossing that boundary are A2UI data and user actions.
export function mountNative(container, source, { surfaceId, live = false, theme, onDraft }) {
  const card = createA2UI(source, { surfaceId, live, theme, onDraft })
  const processor = new MessageProcessor([basicCatalog], undefined, {
    unifiedOutbound: true,
    outboundListener(message) {
      if (message.action) receive(card.handle(message))
    },
  })
  function receive(messages) {
    if (messages.length) processor.processMessages(messages)
  }
  const element = document.createElement('a2ui-surface')
  let subscription
  processor.onSurfaceCreated(surface => {
    element.surface = surface
    if (live) subscription = surface.dataModel.subscribe('/inputs', inputs => receive(card.update(inputs)))
  })
  processor.onSurfaceDeleted(() => subscription?.unsubscribe())
  processor.processMessages(card.initial)
  container.append(element)

  return () => {
    element.remove()
    processor.processMessages(card.dispose())
    processor.dispose()
  }
}
