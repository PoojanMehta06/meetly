const P = ({ children, size = 22, ...r }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...r}>{children}</svg>
);
export const MicIcon = (p) => <P {...p}><g transform="translate(0,1.1)"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z"/></g></P>;
export const MicOffIcon = (p) => <P {...p}><g transform="translate(0,1.1)"><path d="M19 11h-2a5 5 0 0 1-.6 2.4l1.5 1.5A7 7 0 0 0 19 11zM15 11V5a3 3 0 0 0-5.9-.8L15 10.1zM4.3 3 3 4.3l6 6V11a3 3 0 0 0 4.2 2.7l1.5 1.5a5 5 0 0 1-2 .8 5 5 0 0 1-5.7-5H5a7 7 0 0 0 6 6.9V21h2v-3.1a7 7 0 0 0 2.6-1l4.1 4.1 1.3-1.3z"/></g></P>;
export const VideoIcon = (p) => <P {...p}><g transform="translate(0.75,0)"><path d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11z"/></g></P>;
export const VideoOffIcon = (p) => <P {...p}><g transform="translate(0.75,0)"><path d="M21 6.5l-4 4V7a1 1 0 0 0-1-1H9.8l11.2 11.2zM3.3 2 2 3.3 4.7 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 .8-.2L20.7 22l1.3-1.3z"/></g></P>;
export const PresentIcon = (p) => <P {...p}><path d="M21 3H3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5v2h8v-2h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 14H3V5h18zm-9-9-4 4h3v3h2v-3h3z"/></P>;
export const CameraIcon = (p) => <P {...p}><path d="M20 5h-3.2l-1.8-2H9L7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm-8 12.5A4.5 4.5 0 1 1 16.5 13 4.5 4.5 0 0 1 12 17.5zm0-7.3A2.8 2.8 0 1 0 14.8 13 2.8 2.8 0 0 0 12 10.2z"/></P>;
export const FlipIcon = (p) => <P {...p}><path d="M12 6V3L8 7l4 4V8a5 5 0 0 1 4.6 7l1.7 1A7 7 0 0 0 12 6zm-4.6 3L5.7 10A7 7 0 0 0 12 18v3l4-4-4-4v3a5 5 0 0 1-4.6-7z"/></P>;
export const ChatIcon = (p) => <P {...p}><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></P>;
export const PeopleIcon = (p) => <P {...p}><path d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 1.9 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z"/></P>;
export const EndIcon = (p) => <P {...p}><path d="M12 9c-3.3 0-6.4 1-8.9 2.8-.4.4-.6.9-.6 1.4 0 .4.2.8.5 1.1l1.9 1.9c.4.4 1 .5 1.5.2l2.3-1.2c.4-.2.7-.6.7-1.1v-1.9c1.1-.4 2.2-.5 3.3-.5s2.2.1 3.3.5v1.9c0 .5.3.9.7 1.1l2.3 1.2c.5.3 1.1.2 1.5-.2l1.9-1.9c.3-.3.5-.7.5-1.1 0-.5-.2-1-.6-1.4C18.400 10 15.300 9 12 9z"/></P>;
export const HandIcon = (p) => <P {...p}><g transform="translate(-1.9,0)"><path d="M21 7a2 2 0 0 0-2-2 2 2 0 0 0-.7.1A2 2 0 0 0 15 4a2 2 0 0 0-1.2.4A2 2 0 0 0 11 3.3a2 2 0 0 0-2 2V12l-1.6-2.1a1.7 1.7 0 0 0-2.7 2l4.2 6.4A5 5 0 0 0 13 20.5h2.5a5.5 5.5 0 0 0 5.5-5.5z"/></g></P>;
export const PollIcon = (p) => <P {...p}><path d="M5 9h3v10H5zm5.5-5h3v15h-3zM16 13h3v6h-3z"/></P>;
export const BoardIcon = (p) => <P {...p}><path d="M3 17.3V21h3.7l10.9-10.9-3.7-3.7zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7z"/></P>;
export const RoomsIcon = (p) => <P {...p}><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z"/></P>;
export const Logo = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect x="0" y="0" width="64" height="64" rx="14.25" fill="#0F8A85" />
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16.21875 33.375 L16.21875 27.375 A15.78125 15.78125 0 0 1 47.78125 27.375 L47.78125 33.375" stroke="#F4F1EA" strokeWidth="4.375" />
      <path d="M23.25 48.125 L23.25 29.375 L32 38.75 L40.75 29.375 L40.75 48.125" stroke="#E5A74A" strokeWidth="6.5" />
    </g>
  </svg>
);
export const PipIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
    <rect x="12" y="11.5" width="6.5" height="5" rx="1.2" fill="currentColor" stroke="none" />
  </svg>
);
export const UndoIcon = (p) => <P {...p}><path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"/></P>;
export const RedoIcon = (p) => <P {...p}><path d="M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z"/></P>;
