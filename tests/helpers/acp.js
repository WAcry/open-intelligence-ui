import { Ajv2020 } from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import schema from '@agentclientprotocol/sdk/schema/v1/schema.json' with { type: 'json' }

// The ACP schema includes optional integer format hints on unrelated RPCs.
const validator = formats(new Ajv2020({
  strict: false, formats: { uint16: true, uint32: true, uint64: true, int32: true },
})).addSchema(schema, 'acp')
export const isNotification = validator.getSchema('acp#/$defs/SessionNotification')
export const isContent = validator.getSchema('acp#/$defs/ContentBlock')
