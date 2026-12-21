import { useEffect, useRef, useState } from 'react';
import { JournalEngine } from '../../Components/Comman/VR/JournalEngine';
import { useVrProjects } from '../../lib/useVrProjects';
import coverImg from '../../Assets/journal-cover.jpeg';
import EnterOverlay from './EnterOverlay';
import './VRJournal.css';

// Works as a normal page (mouse / touch) and as a passthrough VR experience on Meta Quest.
export default function VRJournal() {
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const { projects, categories, loading, usingDemo } = useVrProjects();
  const [xrSupported, setXrSupported] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const engine = new JournalEngine(mountRef.current, {
      coverUrl: coverImg,
      onStarted: () => setStarted(true),
      onSessionEnd: () => setStarted(false),
      onXRError: (e) => setError(e && e.message ? e.message : 'Could not start VR.'),
    });
    engineRef.current = engine;
    const xr = navigator.xr;
    if (xr && xr.isSessionSupported) {
      xr.isSessionSupported('immersive-ar')
        .then((ok) => (ok ? true : xr.isSessionSupported('immersive-vr')))
        .then(setXrSupported)
        .catch(() => setXrSupported(false));
    }
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!loading && engineRef.current) engineRef.current.setData({ projects, categories });
  }, [loading, projects, categories]);

  return (
    <div className="vrj">
      <div className="vrj__stage" ref={mountRef} />
      {!started && (
        <EnterOverlay
          loading={loading}
          usingDemo={usingDemo}
          xrSupported={xrSupported}
          error={error}
          onEnterXR={() => {
            setError('');
            engineRef.current && engineRef.current.enterXR();
          }}
          onExplore={() => engineRef.current && engineRef.current.startExperience()}
        />
      )}
      {started && (
        <a className="vrj__back" href="/">
          Back to site
        </a>
      )}
    </div>
  );
}