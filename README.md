# P2P Demo (WebRTC, manual signaling, no server)

This is a minimal static web app that establishes a WebRTC DataChannel using only public STUN and manual copy/paste signaling. It attempts NAT hole punching. No rendezvous server is used.

Important notes:
- Success is not guaranteed. Many symmetric NATs and corporate networks require TURN (a relay server). This demo is for experimentation.
- Both peers open this page (e.g., deployed on Vercel). One acts as Initiator, the other as Responder.
- They exchange base64 blobs containing SDP offers/answers via any channel (messenger, email, etc.).

## How to use

1. Both users visit the same URL of this app.
2. Choose roles:
   - Initiator clicks "Create Offer" and shares the generated blob.
   - Responder pastes that blob into "Peer blob", clicks "Create Answer", then shares their blob back.
3. Initiator pastes the Responder's blob into "Peer blob" and clicks "Set Remote".
4. When the DataChannel is open, chat works.

The app waits for ICE gathering to complete before generating the blob (no trickle ICE). This bundles all candidates found via STUN.

## Local development

- Serve statically (no build needed). For example:

```bash
python -m http.server 5173
```

Then open `http://localhost:5173`.

## Deployment

- Deploy the three files `index.html`, `script.js`, `styles.css` as a static site (e.g., Vercel, Netlify, GitHub Pages). No server code is needed.

## Why no rendezvous server?

WebRTC normally requires signaling to exchange SDP between peers. Here we copy/paste manually. That still leaves NAT traversal. STUN can discover public-reflexive candidates; if your NATs are compatible, a direct connection may form. If not, TURN (a relay server) is required.

## Privacy & security

- The SDP blobs include IP address candidates visible to the peer.
- Do not use on untrusted networks or for sensitive data.
- This demo is provided as-is with no guarantees.

## License

MIT
