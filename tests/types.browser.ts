import { MessageProcessor, basicCatalog } from '@a2ui/web_core/v1_0'
import { createA2UI } from 'open-intelligence-ui/a2ui'

const surface = createA2UI('<title>Example</title>', { surfaceId: 'preview' })
const processor = new MessageProcessor([basicCatalog], undefined, {
  unifiedOutbound: true,
  outboundListener(message) {
    if (message.version === '1.0' && 'action' in message) {
      processor.processMessages(surface.handle(message))
    }
  },
})
processor.processMessages(surface.initial)
processor.processMessages(surface.update({}))
processor.processMessages(surface.dispose())
processor.dispose()
