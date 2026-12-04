# Meetly

A Google Meet style video meeting app built with React, Vite and WebRTC (PeerJS). No backend of your own.

**Live demo:** https://meetlyweb.vercel.app

![Home](docs/home.png)

## Features
- New meeting makes a Meet-style code (`abc-defg-hij`). Join by code or invite link (`/?room=abc-defg-hij`).
- Lobby with camera preview, name, mic and camera toggles.
- Full mesh video and audio, up to 12 people.
- Roles: the creator is the Host, everyone else is a Participant.
- Host controls: mute, turn camera off, remove a participant, end meeting for all.
- Screen sharing (Present button), shown as a large tile.
- Live captions (CC) using the browser Web Speech API.
- File sharing in chat (up to 10 MB per file).
- In-call chat, clock and meeting code bar.
- Dark UI with animations. Mobile layout with bottom sheets for People and Chat.

| Lobby | In call | Host controls |
|---|---|---|
| ![Lobby](docs/lobby.png) | ![Call](docs/call.png) | ![Host](docs/host-controls.png) |

Mobile (390x844):

![Mobile 1](docs/mobile-1.png)
![Mobile 2](docs/mobile-2.png)

## Setup
1. Install Node.js 18+.
2. `npm install`
3. `npm run dev` and open http://localhost:5173 in Chrome. Allow camera and mic.
4. Click New meeting, enter a name, start. Share the invite link.
5. Join from another tab or device with the link or code.

Build: `npm run build`. Deploy: `npx vercel deploy --prod` (`vercel.json` rewrites all paths to `index.html`).

## Project structure
- `src/App.jsx` home, lobby and room stages
- `src/hooks/useMeeting.js` PeerJS mesh, roles, host controls, screen share, captions, files
- `src/components/` Home, Lobby, Room, VideoGrid, VideoTile, Chat, People, Controls, Brand, Icons
- `src/styles.css` all styling

## Known limits
- Full mesh: every person connects to every other person. Comfortable for about 4 to 6 people, gets laggy toward 12.
- No TURN server. Strict networks or some mobile data connections may fail to connect.
- Host controls are enforced in the app only. There is no server, so a modified client could ignore them. If the host leaves or closes the tab, the meeting ends for everyone.
- Peers find each other through the free public PeerJS cloud server.
- Live captions need a browser with Web Speech support (Chrome) and only caption your own voice locally and share it. Real speech has had limited testing.
- Files are capped at 10 MB.
- Tested with automated headless Chrome tabs and mobile emulation. Real phones and other networks have not been tested.

## License
MIT, see [LICENSE](LICENSE).
