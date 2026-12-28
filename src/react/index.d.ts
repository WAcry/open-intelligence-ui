import type { HTMLAttributes, ReactElement } from 'react'
import type { VisualOptions } from '../web/index.js'
export type VisualProps = VisualOptions & Omit<HTMLAttributes<HTMLDivElement>, 'onError' | 'children' | 'dangerouslySetInnerHTML'>
export function Visual(props: VisualProps): ReactElement
