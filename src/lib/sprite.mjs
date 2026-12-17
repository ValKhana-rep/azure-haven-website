// Whether a page needs the inlined icon sprite: some <use href="#…"> reference is in any of the parts given
// (the page body, and the rendered header and footer). The build inlines the sprite only when this is true.
const SPRITE_USE = /<use\s[^>]*href="#/

export const usesSprite = (...parts) => parts.some((part) => SPRITE_USE.test(String(part ?? '')))
