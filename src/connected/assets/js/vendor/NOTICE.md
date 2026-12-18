# Vendored files (do not edit)

These files are copied, byte for byte, from the ACC shared call core (S2-1, branch `air/s2-1-call-core`, commit `37737f5`
of the ACC repository, path `apps/ai_call_center/ai_call_center/public/js/call/`). The website never edits them. A change
starts in the ACC repository; the new bytes then come here with new pins in `src/lib/call-vendor.mjs`.

| File | Source | SHA-256 |
| --- | --- | --- |
| `acc-call-core.js` | `acc-call-core.js` (IIFE, sets `window.AccCall`) | `568f0ef8c1a3e463fb813c02406edbdbfaab7f21c21e40a35dfccfa5b6dc4006` |
| `acc-call-core.mjs` | `acc-call-core.mjs` (ES module wrapper, not loaded by the page) | `b7fd66f459578a5c2a7db08be4fb2e05058ed2dedc3cd1c263988936f3e6644c` |
| `livekit-client.umd.js` | livekit-client 2.26.2, UMD bundle (sets `window.LivekitClient`) | `98f28b9999472f45fb933b1ee566fefb6abed399f8154345642fce8de4aa2494` |
| `LICENSE-livekit-client` | Apache License 2.0, the licence text for livekit-client | `09e8a9bcec8067104652c168685ab0931e7868f9c8284b66f5ae6edae5f1130b` |

Changed copy: `acc-call-core.js` differs from the S2-1 source above by one change (S2-4, branch `air/s2-4-call-ui`). A new
`acceptMetadata()` emits a `metadata` event with the parsed document on every accepted (higher-epoch) update, and `finish()`
captures the last metadata (end.reason) before `room` is cleared. The ACC copy must get the same change, then the pin is
updated again.

Licences: livekit-client is Apache-2.0, copyright LiveKit, Inc. (see `LICENSE-livekit-client`). `acc-call-core.js` and
`acc-call-core.mjs` are the project's own code under the project's licence. The build checks every hash above
(`verifyVendor` in `src/lib/call-vendor.mjs`) and fails when a file differs or is missing.
