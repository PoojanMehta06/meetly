import React from 'react';

// A render crash used to leave a blank white page, which is what a phone shows after Android
// discards and restores the tab. This catches it and offers the way back: the room is kept in
// sessionStorage, so a reload puts the person straight back in the meeting.
export default class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { try { console.error('Meetly recovered from a render error', err, info); } catch {} }
  rejoin = () => { try { location.reload(); } catch {} };
  home = () => { try { sessionStorage.removeItem('meetly-live'); } catch {} location.href = '/'; };
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="page center">
        <div className="card slide-up">
          <h2>Reconnecting...</h2>
          <p className="muted">The call is still running. Tap below to come back into the meeting.</p>
          <div className="stack">
            <button className="btn primary big" onClick={this.rejoin}>Back to the meeting</button>
            <button className="btn big" onClick={this.home}>Leave and go home</button>
          </div>
        </div>
      </div>
    );
  }
}
