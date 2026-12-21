// Landing card shown before the experience. Includes the space requirements notice before entering XR.
export default function EnterOverlay({ loading, usingDemo, xrSupported, error, onEnterXR, onExplore }) {
  return (
    <div className="vrj-enter">
      <div className="vrj-enter__card">
        <h1 className="vrj-enter__title">Portfolio journal</h1>
        <p className="vrj-enter__lead">Flip through my projects in a book you can hold, in VR or right here on screen.</p>

        <div className="vrj-enter__space">
          <strong>Before you enter VR</strong>
          <p>
            Clear about 2 m x 2 m (6 ft x 6 ft) and keep your Guardian boundary on. You will see the room around you, and the journal appears inside a glowing circle on the
            floor. Step outside the circle and it fades away.
          </p>
        </div>

        <div className="vrj-enter__actions">
          <button className="vrj-btn vrj-btn--lime" disabled={!xrSupported || loading} onClick={onEnterXR}>
            {loading ? 'Loading projects' : 'Enter VR'}
          </button>
          <button className="vrj-btn vrj-btn--ghost" disabled={loading} onClick={onExplore}>
            Explore on screen
          </button>
        </div>

        {!xrSupported && <p className="vrj-enter__note">VR needs the Meta Quest Browser over HTTPS. You can still explore on screen.</p>}
        {usingDemo && <p className="vrj-enter__note">Showing demo projects because the database could not be reached.</p>}
        {error && <p className="vrj-enter__note vrj-enter__note--error">{error}</p>}
      </div>
    </div>
  );
}