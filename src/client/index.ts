import { createElement } from 'react'
export const inject = ['slots']
export function apply(ctx: { slots: { inject(name: string, fn: () => unknown): unknown; register(options: any, component: any): unknown } }) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'knowledge-studio' }, () => createElement('iframe', { title: '设计知识工作台', src: '/kb-app', style: { width: '100%', height: '100%', border: 0 }, referrerPolicy: 'no-referrer' })))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: 'knowledge-studio', order: 21, label: () => '设计知识' }, () => createElement('span', { 'aria-hidden': true, style: { fontWeight: 600, fontSize: 15 } }, '知')))
}
