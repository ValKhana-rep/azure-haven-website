# Wren, the concierge panel (all pages)

Wren searches the answers the site has published, in the browser. It is not a person and not an AI, and it says so in the
subtitle, the opening line, and the launcher's aria-label. It cannot take a reservation or see availability.
Copy is from `content/COPY.md` section 3.

## What the eye should meet
1. The launcher, "Ask Wren": a quiet, sea-blue control at the bottom corner, at least 44px high. Not a bubble, not an avatar, no
   pulsing, no unread dot. Nothing about it should suggest a human is typing.
2. The panel title "Wren" and the plain statement under it. These must stay visible when the panel opens.
3. The answer: the item title as a small heading, one or two short paragraphs, the quoted source line, then links
   (the right page, "Request <item>" to `reserve.html?item=<id>`, tel:/mailto: on a no-answer).

## Markup it builds (class names only; no inline style except two custom properties)
`button.wren__launcher` and `dialog.wren#wren-panel` (non-modal, opened with `show()`, so the page behind stays usable):
`.wren__head` (`.wren__title`, `.wren__close`, `.wren__sub`), `.wren__log[role=log]` with `.wren__msg--user|--wren`
(`.wren__who`, `.wren__body`, `.wren__answer-title`, `.wren__p`, `.wren__source`, `.wren__links`, `.wren__also`, `.wren__chips`),
`.wren__suggest`, `form.wren__form` (`.wren__label`, `.wren__input`, `.wren__send`, `.wren__help`), `.wren__note`.
State: `dialog[data-state=open|closed]`, `launcher[aria-expanded]`. The panel is invisible with JS off, and every answer it knows
is on the FAQ and item pages, so nothing is lost.

## Keeping Reserve uncovered (the design wave must honour this)
On open and on resize, Wren finds any link to `reserve.html` (or `[data-reserve]`) that sits inside a fixed or sticky ancestor and
sets on `<html>`:
- `--wren-clear-bottom`: height of a fixed bar at the bottom (for example a phone Reserve bar), else `0px`.
- `--wren-clear-top`: height of a sticky or fixed header that holds Reserve, else `0px`.

The skin must use them:
- Launcher: `position: fixed; right: 1rem; bottom: calc(var(--wren-clear-bottom, 0px) + 1rem)`.
- Panel on phones (up to about 40em): `position: fixed; inset: auto 0.5rem calc(var(--wren-clear-bottom, 0px) + 4rem) 0.5rem;
  max-height: calc(100dvh - var(--wren-clear-top, 0px) - var(--wren-clear-bottom, 0px) - 6rem); margin: 0`, flex column,
  `.wren__log` `flex: 1; overflow: auto; overscroll-behavior: contain`. The header Reserve and the bottom Reserve bar stay visible and tappable.
- Panel on desktop: about 26rem wide, bottom right, same max-height rule. Never full width, never full height.
- Do not use `header` as an element selector in the global skin without a class: Wren uses a `div` for its head for that reason.
- Honour `prefers-reduced-motion`: no slide or fade is required; if one is used, 150ms opacity only.
- Focus ring on every control, 24px minimum target (chips and links 44px high on phones).

## Layout idea
Desktop: a narrow column, answer text at roughly 62 characters, links as a plain vertical list, chips as outlined buttons that wrap.
Phone: a bottom sheet that stops below the header; the input and Ask button pinned at the bottom of the panel with the note
under them. Suggested questions disappear after the first question so the answer gets the room.

## Must not become
- A chat-bubble skin with avatars, typing dots, "online" badges or timestamps. It is a search with a conversation log.
- A row of identical rounded cards for answers or chips. Answers are plain text blocks separated by space and a hairline.
- A panel that hides the Reserve action, or a launcher that sits on top of it.

## Keyboard and screen reader
Launcher: button, `aria-haspopup=dialog`, `aria-expanded`. Opening moves focus to the input; Escape or Close returns focus to whatever opened it.
Log is `role=log`, `aria-live=polite`, focusable so it can be scrolled by keyboard. Any control on any page with `data-wren-open`
(optionally `data-wren-q="a question"`) opens Wren and asks it; use this for the FAQ page's "Ask Wren" buttons.
