import{test}from'node:test';import assert from'node:assert/strict';import{themePreview}from'../src/host/theme-preview.ts';import{designThemes}from'../src/host/ui-theme-catalog.ts';
test('theme thumbnails show the catalog layout family, beyond swapping colors',()=>{
 const themes=['pc-ink-atelier','pc-swiss-ruler','pc-deep-console','app-story-full','app-chat-bubble','app-ring-dashboard','app-map-pills'];const previews=themes.map(id=>themePreview(id));for(const svg of previews)assert.match(svg,/data-layout-pattern=/);assert.ok(new Set(previews.map(s=>s.match(/data-layout-pattern="([^"]+)"/)?.[1])).size>=6)
 const all=designThemes.map(t=>themePreview(t.id));assert.ok(new Set(all.map(s=>s.match(/data-layout-pattern="([^"]+)"/)?.[1])).size>=24);for(const svg of all){assert.match(svg,/组件.*示意|布局.*示意/);assert.doesNotMatch(svg,/<script|https?:\/\/(?!www.w3.org)/)}
})
