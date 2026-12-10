import React from 'react';
import { Play, ArrowRight } from 'lucide-react';

const HERO_IMG = 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/d5235021e_generated_0f8eb536.jpg';
const DEMO_VIDEO = 'https://media.base44.com/videos/public/694db571cf9dcb239e37fc90/d5b8bb60d_Generate_a_video_of_a_customeronline-video-cuttercom.mp4';

export default function EditorialHero({ hero, onGetStarted }) {
  return (
    <>
      <section className="hero">
        <div className="kick">Stop paying 28% to delivery apps</div>
        <h1>Launch Your <em>Restaurant's</em> Own App</h1>
        <p className="sub">Your own branded ordering app and website. Zero commission, paid straight to your account.</p>
        <p className="desc">We provide the technology so you can focus on the food. Get a stunning, branded ordering system that gives you full control over payments and customer data.</p>
        <div className="ctas">
          <button type="button" className="btn pri" onClick={onGetStarted}>
            Start Free Trial <ArrowRight className="w-4 h-4" />
          </button>
          <button type="button" className="btn">
            <Play className="w-4 h-4" /> {hero.ctaSecondaryText}
          </button>
        </div>
        <div className="hpic">
          <img src={HERO_IMG} alt="Chef plating a dish at a restaurant pass" />
          <div className="vid">
            <video src={DEMO_VIDEO} autoPlay loop muted playsInline controls />
          </div>
        </div>
      </section>
      <div className="stats">
        {hero.stats.map((s, i) => (
          <div className="stat" key={i}><b>{s.value}</b><span>{s.label}</span></div>
        ))}
      </div>
    </>
  );
}