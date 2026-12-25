# Meetly

A Google Meet style video meeting app built with React, Vite and WebRTC (PeerJS). No backend of your own.

**Live demo:** https://meetlyweb.vercel.app

![Home](docs/home.png)

## Features
- Start a room and get a code like `abc-defg-hij`. Join by code or invite link (`/?room=abc-defg-hij`).
- Joining is never silent: a guest sees "Reaching the host..." until the link to the host is open, and if it cannot open they get a "Could not reach the meeting" card with Try again and a hint about in-app browsers, instead of an empty room.
- Clean dark UI with one teal accent, a left tool rail and a control dock.
- Lobby with camera preview, name, mic and camera toggles.
- Full mesh video and audio, up to 12 people.
- Roles: the creator is the Host, everyone else is a Member.
- Host handover: the host can leave and the next member becomes host; the code keeps working. The creator reopens the link in the same browser to take host back.
- Video quality: up to 1080p/30fps on laptops (720p on phones), per-call bitrate caps that step down as the call grows (2.5 Mbps for 1:1 down to about 220 kbps at 10+ people), sharp screen share (detail hint). Audio: mono 48 kHz Opus capped at 48 kbps (32 kbps on weak links) with echo cancellation, noise suppression and gain control. Every link also self-tunes from its own RTT and packet loss.
- Host controls: mute, turn camera off, remove, end meeting for all. The host can also ask a member to unmute or turn the camera on. The member gets Accept or Decline, nothing is forced.
- Class mode: raise hand (people with a raised hand are listed first, the host can lower hands) and polls (host launches, everyone votes, live results, host closes).
- Screen sharing, shown as a large tile.
- File sharing in chat (up to 10 MB per file) and in-call chat.
- Mobile layout with bottom sheets for tools.

| Home | Lobby | In call (desktop) |
|---|---|---|
| ![Home](docs/home.png) | ![Lobby](docs/lobby.png) | ![Call](docs/call.png) |

Mobile (390x844):

![Mobile call](docs/mobile-1.png)
![Polls panel](docs/mobile-2.png)

## Setup
1. Install Node.js 18+.
2. `npm install`
3. `npm run dev` and open http://localhost:5173 in Chrome. Allow camera and mic.
4. Click New meeting, enter a name, start. Share the invite link.
5. Join from another tab or device with the link or code.

Build: `npm run build`. Deploy: `npx vercel deploy --prod` (`vercel.json` rewrites all paths to `index.html`; `/api` functions are matched before that rewrite).

### TURN relay (optional)

Calls are peer to peer. Two people behind strict carrier or office NAT often cannot reach each other
directly, and then the call needs a relay. Meetly gets one from Cloudflare Realtime TURN:

1. Create a TURN key in the Cloudflare dashboard under Realtime → TURN Server (or with the API).
2. Set `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` as environment variables on the deployment.
3. Redeploy.

`api/turn-credentials.js` turns the key into short-lived credentials for each browser, so the key
itself never reaches a client. With the variables unset the endpoint answers `{ configured: false }`
and the app keeps PeerJS's built-in servers: no relay of ours, nothing broken.

## Project structure
- `src/App.jsx` home, lobby and room stages
- `src/hooks/useMeeting.js` PeerJS mesh, roles, host controls, screen share, files
- `src/components/` Home, Lobby, Room, VideoGrid, VideoTile, Chat, People, Polls, Controls, Brand, Icons
- `src/styles.css` all styling

## Room lifecycle: a host that disappears does not end the meeting

- A host that switches apps on a phone, drops its signalling socket or is suspended by the browser keeps the meeting. The room's identity (the meeting code) is never given up: the host retries its own code id with a backoff that settles at 12 seconds and never shows "already in use" for what is almost always its own stale registration. Before this, five retries over about 22 seconds ended the meeting on the host's own screen and left everyone else waiting for a host that was never coming back.
- Everyone else stays in the call: the host keeps its place in the list marked **Reconnecting** for up to five minutes, the strip at the top says the host's connection dropped and that the call with everyone else keeps running, and each participant's tiles, chat, polls and whiteboard stay exactly as they were. The strip appears after about a minute without a beat from the host, not instantly: a backgrounded phone is throttled to roughly one heartbeat a minute, so a shorter window would cry wolf every time the host switched apps for a moment.
- A host that reloads, or whose tab the browser discarded, takes its own code id back instead of downgrading to a member: it tries the id first, and if nobody answers the code id at all it takes the room's identity back rather than waiting for a host that is itself. When it is back, guests reconnect to the same room and code, not a new one.
- Nothing but the host choosing **End meeting for all** (or the host locking the room, the meeting being full, or the host removing you) ends a call. A network or signalling error is a reconnect state, not a dead end: the signalling connection is rebuilt with a backoff and the people already connected keep talking to each other meanwhile.
- A worker-timer heartbeat keeps a steady beat while the page is in the background, where browsers throttle page timers to about once a minute, so a phone-hosted room is not treated as abandoned. This works with the existing auto Picture-in-Picture and the canvas keepalive, not instead of them.
- Also fixed in this pass: a microphone or camera that will not switch now says why instead of leaving the button unchanged; a poll vote is never stored under a key that reads as "me" on someone else's screen; a link that had been pushed onto the relay goes back to normal candidates once it recovers; and turning the mic back on no longer leaves a second, dead audio track in the local stream.

## Call fixes from testing on real devices

- **Your microphone now works with the camera off.** Audio had its own `<audio>` element, because a person whose camera is off sends a placeholder video track that produces no frames, and a `<video>` element that never receives a frame never starts playing - so their voice was silent for everyone until a camera was switched on. Remote audio is now played by a dedicated audio element that is not tied to video at all, and one tap anywhere in the page starts any track the browser held back.
- **Microphone and camera pickers** are a control group at the top right of the video area, not a small chevron under the call buttons at the bottom. They are larger, show the device name, and are readable on a light background (white pill with a dark label); the list opens under the button. They still only appear on pointer-first machines, and only when there is more than one device to choose between.
- **Chat attachments.** The camera button in the chat now opens the camera itself (an in-app preview with Send photo) instead of the file picker, so taking a photo attaches it on any device; the attach control still opens the picker. A file attached while nobody else is in the meeting now appears in your own chat with a plain note that it was not shared, instead of appearing to do nothing. Files can also be dropped onto the chat or pasted into it.
- **Device pickers on the buttons.** The microphone and camera lists belong to the microphone and camera buttons in the call dock: a chevron on the button's top-right corner opens the list upward, right-aligned to the button and clamped inside the screen. Nothing floats over the video area any more, and the same control works on phones.
- **The lobby mic meter is always readable.** It carries its own solid plate, so the level bar and its caption stay crisp over a bright frame, a dark frame or a frame with a background effect on it, in both themes.
- **Miniplayer controls.** The Document Picture-in-Picture window now carries the three controls that matter there - microphone, camera and leave - with their state visible (red when muted or off). Leave in the miniplayer hands the host role on if someone else is there, and otherwise ends the meeting, the same as the in-call Leave.
- **Video label.** The name label over each tile no longer uses a backdrop blur. It sat directly on top of a live 1080p frame, so the browser re-blurred a video layer every frame on every tile; phones already had it off. The solid tint looks the same and costs nothing.

## Reactions, the lobby mic check and the screen lock

- **Reactions land on the tile of the person who sent them.** The emoji tray in the dock sends a reaction to everyone, and it now rises from the sender's own tile instead of floating somewhere over the video area, so a full call shows who reacted, not just that someone did.
- **Microphone level in the lobby.** A meter under the camera preview shows your microphone working before you join, with "Say something to test your microphone" when it is quiet and "Microphone is off" when the mic is muted, so you find out here rather than from other people in the call.
- **The screen stays awake during a call** where the browser allows it: Chrome on Android, and Chrome or Edge on desktop, through the Screen Wake Lock API. The browser releases the lock whenever the page goes to the background, so it is requested again on the way back, and it is released when you leave the call. iOS Safari has no such API, so there the screen can still sleep; nothing in the app pretends otherwise. The Android app's own foreground service keeps the call alive separately, with its own CPU wake lock.

## Camera switch on phones and tablets

- The front/rear camera switch is now a button in the call dock on every touch device, and in the device panel at the top right of the video area on tablets and laptops. Before, it was guessed from the camera's reported capabilities and hidden on phones and tablets that reported only one camera entry, which is why it was missing on his phone and tablet.
- Switching re-acquires the camera with the other facing mode and swaps it into every call, so nobody drops and the microphone is untouched. If the device really cannot switch, the app says so instead of leaving the tap unanswered.

## Audit round: what changed

- Reload or restore mid-call can no longer leave a blank page. The resume path bounds every camera and microphone request to 8 seconds, and if nothing comes back it shows "Your call is still open" with Rejoin and Go home instead of an empty screen.
- A peer whose media never arrives is an avatar with a "Connecting" badge, not a black rectangle with a name.
- The call pops out by itself when you switch tabs, and only that: there is no pop-out button. The "Pop the call out when I switch tabs" setting is the single control, and off means off - including the browser media-session path that fires when Chrome makes its own automatic picture-in-picture, and including a window that is already open when the setting is switched off mid-call.
- The service worker is registered, so the installable app and the cached shell are real rather than claimed.
- Background effects keep the camera's resolution (up to 1280 wide) instead of dropping the call to 640x360, and no longer silence your own preview.
- Two people sharing at once no longer draw on top of each other: the first sharer takes the big cell and everyone else, sharers included, goes in the strip.
- Two tabs in the same browser no longer delete each other: the ghost window is longer than the heartbeat interval.
- Chat and files say plainly when nobody received them, and a late joiner gets the recent conversation instead of an empty panel.
- A shared screen carries its own sound, so presenting a video is no longer silent.
- Someone joining while breakout rooms are running is put in the smallest room instead of an empty grid.
- Host handover goes to a co-host first, then to whoever has been in the room longest.
- The whiteboard draws only the new points of each batch instead of redrawing every stroke, and the eraser really erases (it removes pixels instead of painting the background colour).
- The pin button no longer appears on your own tile when you are alone, and the fps counter is gone from the room header.
- Phone: one or two people fill the screen instead of a small tile with empty bands; an open panel stops above the bottom rail so People, Chat, Polls, Rooms and Board stay tappable; the reaction tray sits above the rail; and the chat's file warning belongs to the composer instead of floating between the messages and the input.

## Known limits
- Full mesh: every person connects to every other person. Comfortable for about 4 to 6 people, gets laggy toward 12.
- Peers find each other through the free public PeerJS cloud server, and PeerJS's own default ICE list (Google STUN plus the shared public `turn.peerjs.com` relay) is used as it comes. There is no TURN server of our own, so a strict network can still fail to connect; a Metered or Cloudflare TURN key in one place would make those networks work.
- Host controls are enforced in the app only. There is no server, so a modified client could ignore them. Host handover and reclaim are app-level too: reclaim uses a token in the creator's browser localStorage, so it works from the same browser and device only. A host that closes the tab, switches apps or loses its connection does **not** end the meeting: the room stays open, everyone keeps their tiles, chat, polls and whiteboard, the host keeps its place marked Reconnecting, and the host rejoins the same room and code when it comes back. Only the host choosing End meeting for all closes the room.
- Video quality is limited by the mesh: each person uploads their video to every other person, so quality drops as the call grows. A server (SFU such as LiveKit) fixes this for big calls.
- Peers find each other through the free public PeerJS cloud server.
- Files are capped at 10 MB.
- Tested with automated headless Chrome tabs and mobile emulation. Real phones and other networks have limited testing.
- Roadmap: a larger SFU-based version with our own TURN, and meeting summaries. Breakout rooms, polls, the whiteboard and the waiting room are already in.

## License
MIT, see [LICENSE](LICENSE).

## Look and video (ship 3)
- Material 3 tonal dark theme with frosted-glass panels (dock, sidebars, dialogs). Solid fallback where backdrop-filter is missing or reduced transparency is on; lighter blur on phones.
- Smooth open/close animations: docked panels slide in and out, dropdowns drop in, centred dialogs fade and scale. All off when the device asks for reduced motion.
- Video is never cropped: tiles use full-frame (object-fit: contain), no forced aspect ratio. Phones in portrait request a portrait camera frame (720x1280), laptops 1280x720.

## Ship 4
- Meet-style grid: equal tiles (16:9 on wide screens, 4:3 on phones) sized so everyone fits on one screen; 2-person phone call shows the other person full with a small self view; phones page after 6 tiles (swipe or dots), desktop after 12. Active speaker gets a highlighted border.
- Names are sent on join (call metadata and hello) and refreshed every 4s; people who leave (button, tab close, network drop) are removed through a leave message, closed-connection detection and a 20s heartbeat timeout.
- The camera is truly released when off (track.stop()) and re-acquired when on, in the lobby and in the call; leaving stops everything including screen share. The mic is soft-muted instead (silenced, not released) so toggling it stays silent on Android; in the lobby it is still fully released.

## Ship 5
- Tiles follow each stream's real shape (from videoWidth/videoHeight, updated on rotation): portrait phone feeds get portrait tiles, laptop feeds get landscape tiles, packed to fit one screen with no black bars. Lobby preview does the same.
- Phones in portrait ask for a portrait camera frame (720x1280, aspectRatio 9:16) and re-ask if the browser still returns landscape; the camera is re-acquired when the phone rotates.
- Your own view is mirrored (not what others see, not screen share).

## Ship 6
- Pops (snackbars) for new chat messages (even with the chat panel open), hand raises, new polls, host asks, and people joining or leaving.
- Unread badges on People (raised hands), Chat, Polls and Rooms, never clipped (buttons no longer clip their children), 9+ for large counts.
- Speaker and hand rings are drawn inside the tile so they are continuous.
- Material 3 tuning: tonal FAB-style call controls with an extended end button, snackbars.
- README screenshots now use illustrated demo avatars (drawn by a script, no real people) fed in as the camera.

## Ship 7
- Breakout rooms: Automatic (random even split) or Manual (host picks a room per person), and the host can move people between rooms while they run.
- Screen share works on desktop Chrome, Edge, Firefox and Safari (macOS): capture constraints fall back automatically where a browser rejects them, and real failures (capture busy, blocked, no track) show a clear message instead of failing silently. Android Chrome and iPad/iPhone Safari genuinely cannot capture the screen, so the button is dimmed there with a note naming the limitation. Viewing someone's shared screen works everywhere.
- Phones and touch devices skip the blur effects over live video to keep calls smooth.

## Ship 8
- Reactions (emoji float up for everyone), pin/spotlight (local, per viewer; others sit in a strip with their real shapes), light/dark theme toggle (remembered).
- Chat: reply to a message (quoted), emoji tray, inline photo preview (png/jpg/gif/webp, peer to peer, 10 MB max).
- Host controls: **waiting room** (host admits or denies each newcomer), **meeting lock** (nobody new can join), **co-hosts** (host can promote a member; co-hosts can mute, turn cameras off, remove and admit). All app-level, with no server enforcing them.
- Scheduling: a Schedule button on the home page builds an invite link and a calendar file (.ics) in your browser, plus an Add to Google Calendar link. Nothing is stored.
- Attendance: the host can download a CSV (name, joined, left, minutes) from the People panel. Built in the host's browser from live events; nothing is stored on a server.
- Whiteboard (Board button): shared canvas with freehand pen, eraser, shapes, text, images, several boards, pan and zoom, and a laser pointer.
  - Smooth strokes: pen lines are curves through the midpoints of the sampled points, not straight segments.
  - Shapes: one Shapes button opens a gallery of 41 shapes, grouped as Lines, Rectangles, Basic shapes, Arrows, Flowchart and Stars & banners, each tile drawing its own outline. The button shows the shape you have chosen; the gallery closes on a pick, a press anywhere else, or Esc, and every shape is a real drag-sized object rather than a fallback. Undo/redo treats each one as a single thing.
    - Desktop: the gallery opens under the button, seven tiles a row, and never leaves the panel. Tablet: centred over the board, six a row. Phone: a full-width sheet, four a row, with its own scroll and safe-area padding at the bottom.
  - Text: click with the Text tool, type, click away to commit; the text stays on the board as an object.
  - Colour: the six swatches plus one custom colour, applied to pen, shapes and text.
  - Pages: Board 1 of N, with back, forward and add. Each board keeps its own items, and the page you are on is shared with everyone.
  - Images: insert a picture from the device. It is downscaled to at most 900px and JPEG-compressed on the way in, then shared like any other item.
  - Pan and zoom: wheel or pinch from 60% to 400%, a pan tool, and a Fit button back to fit-to-screen.
  - Laser pointer: a red glow that trails and fades, for pointing at something without marking the board.
  - The host can allow everyone to draw or keep the board view-only; host or co-hosts can clear it. Everything lives only in the call (peer to peer); nothing is stored.
  - The board is cream ruled paper with a soft margin rule on wide screens, and the toolbar sits in two short rows above it, so the board keeps most of the space on a phone.
- Background blur and replacement (desktop only, top-bar menu): MediaPipe selfie segmentation runs on your device. The model and runtime are hosted on this site (public/mp), so no frame leaves your computer. The output keeps the camera's own resolution up to 1280 wide while the segmentation runs on a smaller copy, which is what keeps the frame rate usable, and your own preview keeps its audio so the speaker ring and mic meter still work. It is switched off on phones to protect battery and smoothness. Turning the camera off resets it.

## Ship 9
- Mini call window (PiP): switching tabs during a call opens a small floating window with live video of the person speaking and mic, camera and leave controls. A Dock PiP button in the bar opens it manually for when the browser blocks the automatic switch. Browsers without document PiP keep working as before.
- Friendly permission step in the lobby: nothing asks for mic or camera until you choose to. Allow asks with one tap, deny explains how to re-enable in the browser, and "Continue without" joins anyway.
- Sounds: a soft chime when a hand goes up or down. No other UI sounds.
- Icons come from one vector, `assets/logo.svg`, the direction 01 mark: a #0F8A85 rounded plate, a cream headphone dome and an orange M. `npm run icons` runs `scripts/build-icons.py`, which renders every size with headless Chrome and never resizes by hand: favicon 16/32/48 and .ico, PWA 192/512 plus a maskable 512 with the mark inside the safe circle, Apple touch 180, Android adaptive foregrounds (opaque plate colour, no grid drawable, mark inside the 66dp safe zone) and round/legacy launcher icons, and the splash images. Every layer is rendered from the same vector, so nothing is stretched or off-centre.

## Ship 10
- Joining by invite link can no longer fail silently. A guest whose link to the host never opens sees "Reaching the host...", the app retries the connection up to 3 times, and after about 20 seconds they get a "Could not reach the meeting" card with Try again and a note that in-app browsers (WhatsApp, Instagram) often cannot run a call. Before this, the guest landed in an empty meeting with no message.
- The person waiting is shown by the name they typed, not "Guest": the name also travels with the media offer, so the host's waiting list is correct even when the data link has not opened yet.
- The host's own tile is labelled "Host" on a guest's screen until the host's name arrives over the link.
- A connected call to the host, or the host appearing in the participant list, counts as being in the meeting: the "Reaching the host..." label clears as soon as the host is there, a guest whose media link is up is never shown the "Could not reach the meeting" card, and the link is rebuilt the moment the host admits them rather than only on the next retry.

## Settings
The gear in the header opens Settings (it replaces the old theme toggle; the light/dark switch now lives inside it).
- **For me**: theme, display name, join with mic on, join with camera on, auto mini call window (Picture-in-Picture). Saved on this device only (localStorage, no account).
- **Host controls** (host only): who can present, participants can unmute themselves, participants can chat, waiting room, approve screen-share requests, lock once started, allow co-hosts with per-feature toggles (mute, camera off, remove, admit, approve screen share).
- Defaults are saved on the device. Changing a setting inside a meeting applies to that meeting only.
- Host rules are enforced in the app by the participants' browsers. There is no server, so they stop normal use but are not tamper-proof.

- Whiteboard toolbar: Pen and Eraser are explicit toggle buttons (tapping a colour also re-selects the pen), plus undo/redo arrows that remove or restore only your own most recent stroke, synced to everyone.

## Mini call window (Picture-in-Picture)
There is no PiP button. The mini window opens by itself when you leave the tab or app, and closing it never ends the call (audio keeps running; a silent keep-alive holds the page awake).
- Desktop Chrome/Edge: live Document PiP with every tile (fitted, speaker ring, "You"). The window carries its own inline styles plus the app stylesheet, so it always opens styled.
- The call pops into a small always-on-top window by itself when you switch tabs or leave the app. That window carries microphone, camera and leave. Browsers only open it when they decide to, so it is best effort; the call itself keeps running either way.
- Android Chrome: all tiles are drawn on one canvas and floated as video PiP. Chrome only allows auto-enter under its own rules (it must offer the media-session "enter picture-in-picture" action, which Meetly registers). If Chrome declines, the call simply continues in the background. Auto-entry is best effort, not a promise: on desktop Chrome the automatic attempt from a background switch is usually refused because a click is required, which is why the button exists and why Settings calls it best effort.
- iOS suspends a backgrounded page. Fully custom PiP buttons and guaranteed auto-enter need the native app.

## Layout by screen size (automatic, no reload)
- 761px and wider (laptop, tablet, unfolded foldable): Chat, People, Polls and Rooms dock beside the video grid like Google Meet. The grid re-fits into the remaining space, so tiles never sit under the panel. The whiteboard docks from 1000px up and opens as a centred sheet on narrower tablets so it stays usable.
- 760px and narrower (phones, folded cover screens): panels stay a centred sheet.
- It follows the screen live (rotate, resize, fold or unfold) with media queries and ResizeObserver, no fold API needed.

## Install as an app (PWA)
Meetly is an installable web app (manifest, icons, service worker, safe-area aware, standalone display).
- **Android / Chrome:** an **Install** button appears on the home page (or use the browser menu, Install app).
- **iPhone / iPad:** open the site in Safari, tap **Share**, then **Add to Home Screen**, then **Add**. A dismissible "Get the app" bar on the home page shows these steps. It hides itself once the app is installed or dismissed (remembered on your device only).
- **Desktop Chrome / Edge:** use the install icon in the address bar.

Not verified on a real iPhone: how iOS runs the installed app (camera and mic permission prompts in standalone mode can differ by iOS version).

## Android app (APK)
`android/` is a Capacitor wrapper that opens the live site (https://meetlyweb.vercel.app) in a WebView with camera and mic permission, so the app always runs the latest version.
- Build (needs JDK 21 and the Android SDK 34): `npm i && cd android && ./gradlew assembleDebug`. The APK lands in `android/app/build/outputs/apk/debug/`.
- It is **debug-signed** (Android's auto-generated debug key, never stored in the repo). Install by enabling "install unknown apps" for your file manager or browser.
- Screen sharing works through a native MediaProjection plugin with a foreground service (the WebView alone has no getDisplayMedia).
- During a call, a microphone-type foreground service with a partial wake lock keeps the call alive in the background, with an ongoing notification and a Leave action. The app asks once to be exempted from battery optimisation. Backgrounding during a call shows a native picture-in-picture view.
- Runtime permission prompts for microphone and camera, and denied-state help.
- Not tested on a real Android phone yet.

## More screenshots
| Host controls | Mobile polls | Mobile call |
|---|---|---|
| ![Host controls](docs/host-controls.png) | ![Mobile polls](docs/mobile-polls.png) | ![Mobile call](docs/mobile-call.png) |

| Whiteboard | Scheduling | iPhone install steps |
|---|---|---|
| ![Whiteboard](docs/whiteboard.png) | ![Schedule](docs/schedule.png) | ![iOS steps](docs/ios-sheet.png) |

Demo faces are illustrated avatars, not real people.

## Weak-network handling
- Every 2 seconds each link is checked for round-trip time and packet loss. On loss above 5% or RTT above 400 ms, video steps down (resolution, then frame rate and bitrate) on that link only, in five levels. It steps back up slowly (about 10 seconds of clean stats per step). Audio is never reduced.
- A tile shows "Fair" or "Weak connection" when that person's link is reduced.
- If a link goes disconnected or failed, an ICE restart is tried, and the person is only dropped after about 10 seconds of failure.
- There is no TURN relay of our own (that needs an account). The app relies on the shared public PeerJS TURN that ships with the library. Very strict networks or long distances can still fail or lag. A free Metered or Cloudflare TURN key would fix most of those.
- A guest whose link to the host never opens is told so: "Reaching the host..." in the top bar while it is trying, a retry every 6 seconds up to 3 times, and after about 20 seconds a "Could not reach the meeting" card with Try again, instead of sitting in an empty room. The host sees the name the person typed even when the data link never opened, because the name also travels with the media offer.
- The host's tile is labelled "Host" on the guest's side until the host's own name arrives.
- Lobby preview and camera now ask phones for an exact portrait 9:16 frame (falling back to ideal, then whatever the camera offers, always shown whole). The avatar and buttons no longer overlap in the camera-off preview.
- Camera video is never cropped or zoomed: the app asks the camera only for a width hint (natural mode), and every tile, the lobby preview and the pinned view show the whole frame (object-fit: contain).

### Participants, rejoining and devices
- Each browser keeps a device id (localStorage) and a per-tab instance id (sessionStorage). Both travel with the join and with every heartbeat, so a person is recognised across a rejoin instead of appearing twice.
- A rejoin from the same tab replaces the old entry at once; a rejoin from the same browser replaces it once the old entry has been quiet for 3 seconds. A second live tab in the same browser is left alone rather than fighting the first.
- A breakout room assignment follows the person across a rejoin: the host re-broadcasts the assignment when a participant is replaced.
- A redial never stacks a second connection on top of a live one. A dial that has not connected after 6 seconds is retried, and a call that stays dead for 25 seconds is dropped, so a half-broken link cannot leave a frozen tile or a ghost in the list.
- Choosing a different camera while the camera is off keeps it off: the choice is remembered and used the next time the camera is turned on. Previously the new camera started sending video while every control still said the camera was off.

### Reload safety
Pull-to-refresh and overscroll bounce are disabled. During a call the browser asks before closing or reloading, and standalone mode blocks F5/Ctrl+R. If the page reloads anyway, the app rejoins the same room with the same name and mic/camera state. This uses only this tab's sessionStorage; nothing is sent to a server.

### Home
The home screen shows a feature showcase (hand raise queue, polls, breakout rooms, whiteboard, waiting room, schedule, attendance, blur, install, no sign-up).
