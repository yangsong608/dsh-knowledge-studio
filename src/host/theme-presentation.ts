import type {DesignTheme} from './ui-theme-catalog.ts'

/** Local rendering rules derived from the curated theme. These are not upstream library CSS. */
export function themePresentation(theme:DesignTheme){
 const type=theme.typography,shape=theme.shape,serif=/宋体|衬线/.test(type)&&!/无衬线/.test(type),mono=/^IBM Plex Mono|^12\/16 点阵|^等宽|^终端/.test(type)
 const headingFont=serif?'"Songti SC", "Noto Serif CJK SC", Georgia, serif':mono?'ui-monospace, "SFMono-Regular", Menlo, monospace':/楷体/.test(type)?'"Kaiti SC", KaiTi, serif':'-apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif'
 const radius=Number(/(\d+)px\s*(?:小|大)?圆角/.exec(shape)?.[1]??theme.tokens.radius),borderWidth=Number(/(\d+)px\s*(?:黑|墨线|青色|蓝白|浅|高光|荧光绿)?(?:边|描边|线)/.exec(shape)?.[1]??1)
 const material=/玻璃|高光边|毛玻璃/.test(theme.family+shape)?'glass':/内凹|内嵌|内发光/.test(shape)?'inset':'solid'
 const shadow=/无阴影|不用阴影|不使用投影/.test(shape)?'none':/硬阴影|偏移阴影/.test(shape)?`${/硬阴影/.test(shape)?8:3}px ${/硬阴影/.test(shape)?8:3}px 0 var(--text)`:/投影|阴影/.test(shape)?'0 8px 24px color-mix(in srgb,var(--text) 15%,transparent)':material==='inset'?'inset 0 1px 8px color-mix(in srgb,var(--text) 14%,transparent)':'none'
 return{headingFont,bodyFont:mono?headingFont:'-apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif',headingWeight:/超粗|粗黑|重字/.test(type)?850:/轻字重/.test(type)?400:650,letterSpacing:/紧字距/.test(type)?'-.04em':/字距|大写/.test(type)?'.04em':'normal',radius,borderWidth,borderStyle:/双线/.test(shape)?'double':'solid',shadow,material,controlHeight:theme.platform==='app'?44:/极高|高密度/.test(theme.density)?32:38,space:theme.tokens.space}
}

export function applyThemePresentation(html:string,theme:DesignTheme){
 const p=themePresentation(theme)
 const css=`<style data-theme-presentation="${theme.id}">
 :root{--font:${p.bodyFont};--radius:${p.radius}px;--space:${p.space}px;--shadow:${p.shadow}}
 body{font-family:${p.bodyFont}}h1,h2,h3,legend,.card-plain dt{font-family:${p.headingFont};font-weight:${p.headingWeight};letter-spacing:${p.letterSpacing}}
 [data-recipe-body] :is(button,input:not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea){font-family:inherit;min-height:${p.controlHeight}px}
 [data-recipe-body] :is(article,.card-plain,.card-illus,.btn){border-radius:${p.radius}px;border-width:${p.borderWidth}px;border-style:${p.borderStyle};box-shadow:${p.shadow}}
 ${p.material==='glass'?'[data-recipe-body] :is(article,.card-plain,.card-illus){background:color-mix(in srgb,var(--surface) 78%,transparent);backdrop-filter:blur(16px)}':''}
 </style>`
 return html.replace('</head>',css+'</head>')
}
