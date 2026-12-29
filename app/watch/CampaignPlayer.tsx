'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ParentInquiryForm from './ParentInquiryForm';

const apply = '/apply?utm_source=cpr_qr&utm_medium=video&utm_campaign=street_anthem';
const contact = 'mailto:mikecprglobal@mississaugamagic.com?subject=CPR%20recruiting%20inquiry%20%7C%20Street%20Anthem';

export default function CampaignPlayer({ src, inquiryEnabled, engagementToken }: { src: string | null; inquiryEnabled: boolean; engagementToken: string | null }) {
  const player = useRef<HTMLVideoElement>(null);
  const [ended, setEnded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [started, setStarted] = useState(false);

  const events = useRef(new Set<string>());
  const measure = useCallback((event: string) => {
    if (!engagementToken || events.current.has(event)) return;
    events.current.add(event);
    void fetch('/api/cpr-campaign/engagement', { method: 'POST', headers: {'Content-Type':'application/json'}, keepalive: true, body: JSON.stringify({token: engagementToken, event}) }).then(r => { if (!r.ok) events.current.delete(event); }).catch(() => events.current.delete(event));
  }, [engagementToken]);
  useEffect(() => { measure('visit'); }, [measure]);

  async function play() {
    const v = player.current;
    if (!v) return;
    if (v.ended) v.currentTime = 0;
    v.muted = false;
    setEnded(false);
    try { await v.play(); setStarted(true); }
    catch { setPlaying(false); }
  }

  return <main className="cpr-watch">
    <header className="cw-brand"><a href="/" aria-label="CPR home"><img src="/cpr-logo.png" alt="CPR Global Prospects" /></a><span>RECRUITMENT · DEVELOPMENT · EXPOSURE</span></header>
    <section className="cw-grid">
      <div className="cw-video">
        {src && !error ? <>
          <video ref={player} src={src} controls playsInline preload="metadata" aria-label="CPR recruiting campaign with music"
            onPlay={() => { measure('play'); setPlaying(true); setStarted(true); setEnded(false); }}
            onPause={() => setPlaying(false)}
            onEnded={() => { measure('complete'); setPlaying(false); setEnded(true); }}
            onError={() => setError(true)} />
          {!started && !playing && !ended && <div className="cw-overlay cw-intro"><span>THE NEXT LEVEL STARTS HERE</span><button onClick={play}>▶ WATCH WITH SOUND</button></div>}
          {ended && <div className="cw-overlay cw-finish"><span>YOUR DREAM. YOUR NEXT MOVE.</span><h2>Who's next?</h2><a className="cw-primary" href={apply} onClick={() => measure('apply')}>Start your CPR application</a><a className="cw-secondary" onClick={() => measure('inquiry')} href={inquiryEnabled ? "#parent-inquiry" : contact}>Parents: request information</a><button onClick={play}>Watch again</button></div>}
        </> : <div className="cw-unavailable"><h2>Discover your next opportunity.</h2><p>The campaign video is currently unavailable. You can still explore CPR and take the next step.</p></div>}
      </div>
      <div className="cw-copy">
        <p className="cw-kicker">FINDING OPPORTUNITY. BUILDING FUTURES.</p>
        <h1>Your dream.<br/><span>Your next move.</span></h1>
        <p>Explore basketball development, exposure and recruiting opportunities for student-athletes.</p>
        <a className="cw-primary" href={apply} onClick={() => measure('apply')}>Start your CPR application</a>
        <p className="cw-note">Standard player-profile creation fee: $100 unless CPR provides a complimentary code. Applications are reviewed before activation.</p>
        <a className="cw-secondary" onClick={() => measure('inquiry')} href={inquiryEnabled ? "#parent-inquiry" : contact}>Parents: request information</a>
        <p className="cw-note">Not ready to apply? Parents and guardians can request information without paying a profile fee.</p>
        <a className="cw-home" href="/">Explore the CPR website</a>
      </div>
    </section>
    <ParentInquiryForm enabled={inquiryEnabled} />
  </main>;
}
