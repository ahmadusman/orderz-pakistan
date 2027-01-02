import React, { useEffect, useRef } from 'react';

// OrderFlow Pakistan — premium main landing page.
// Self-contained: its styles live in the <style> below (scoped to this page's
// lifetime — React removes them on navigation away), its markup is rendered as
// HTML, and the commission calculator + launch countdown are wired in useEffect.
// Light by default, with automatic dark for visitors whose OS prefers dark.

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap');
:root{
  --ink:#17130c; --paper:#f8f4ec; --surface:#f2ebdc; --surface2:#ebe2cf;
  --line:#e2d8c3; --line-strong:#d2c4a6; --muted:#776e5c; --body:#433c2e;
  --gold:#ab8636; --gold-soft:#c3a25b; --gold-bg:#f0e6cf;
  --forest:#16301f; --wa:#1c9b52;
  --shadow-s:0 1px 2px rgba(23,19,12,.04);
  --shadow:0 2px 6px rgba(23,19,12,.05),0 20px 50px -24px rgba(23,19,12,.22);
  --shadow-lift:0 4px 10px rgba(23,19,12,.07),0 30px 60px -28px rgba(23,19,12,.3);
  --disp:"Fraunces",Georgia,serif; --sans:"Inter",system-ui,sans-serif;
  --gut:max(22px,env(safe-area-inset-left,0px)); --gutr:max(22px,env(safe-area-inset-right,0px));
}
@media (prefers-color-scheme:dark){:root{
  --ink:#f4eedf; --paper:#100d07; --surface:#191509; --surface2:#221c0e;
  --line:#2b2414; --line-strong:#3b3118; --muted:#a99d84; --body:#cfc6b2;
  --gold:#d3ad58; --gold-soft:#e0c079; --gold-bg:#251d0c;
  --forest:#0f2417; --wa:#2bb565;
  --shadow-s:0 1px 2px rgba(0,0,0,.4);
  --shadow:0 2px 8px rgba(0,0,0,.4),0 26px 60px -26px rgba(0,0,0,.7);
  --shadow-lift:0 6px 14px rgba(0,0,0,.5),0 36px 70px -28px rgba(0,0,0,.8);
}}
.ofp *{box-sizing:border-box}
.ofp{background:var(--paper);color:var(--body);font-family:var(--sans);line-height:1.65;-webkit-font-smoothing:antialiased;overflow-x:hidden}
.ofp h1,.ofp h2,.ofp h3,.ofp h4{font-family:var(--disp);color:var(--ink);margin:0;line-height:1.1;letter-spacing:-.01em;font-weight:600;text-wrap:balance}
.ofp p{margin:0}
.ofp a{color:inherit;text-decoration:none}
.ofp .wrap{width:100%;max-width:1160px;margin:0 auto;padding-left:var(--gut);padding-right:var(--gutr)}
.ofp .sec{padding-block:clamp(64px,9vw,128px)}
.ofp .eyebrow{font-family:var(--sans);font-weight:600;font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--gold);display:inline-flex;align-items:center;gap:10px}
.ofp .eyebrow::before{content:"";width:22px;height:1px;background:var(--gold);opacity:.7}
.ofp .eyebrow.ctr{justify-content:center}
.ofp .lead{color:var(--muted);font-size:clamp(16px,2.2vw,18.5px);line-height:1.7}
.ofp .hair{height:1px;background:linear-gradient(90deg,transparent,var(--line-strong),transparent);border:0;margin:0}
.ofp .btn{display:inline-flex;align-items:center;gap:9px;font-family:var(--sans);font-weight:600;font-size:15px;padding:14px 26px;border-radius:2px;cursor:pointer;border:1px solid transparent;transition:transform .14s ease,box-shadow .14s ease,background .14s ease,color .14s ease;white-space:nowrap}
.ofp .btn:active{transform:translateY(1px)}
.ofp .btn-gold{background:linear-gradient(180deg,var(--gold-soft),var(--gold));color:#1b1405;box-shadow:var(--shadow-s);font-weight:600}
.ofp .btn-gold:hover{box-shadow:var(--shadow-lift);transform:translateY(-1px)}
.ofp .btn-ink{background:var(--ink);color:var(--paper)}
.ofp .btn-ink:hover{opacity:.9}
.ofp .btn-ghost{background:transparent;color:var(--ink);border-color:var(--line-strong)}
.ofp .btn-ghost:hover{border-color:var(--gold);color:var(--gold)}
.ofp .btn-lg{padding:16px 32px;font-size:16px}
.ofp .min0{min-width:0}
.ofp .announce{background:var(--ink);color:var(--paper);text-align:center;font-size:12.5px;letter-spacing:.04em;padding:9px 16px}
.ofp .announce b{color:var(--gold-soft);font-weight:600}
.ofp header.nav{position:sticky;top:0;z-index:50;background:color-mix(in srgb,var(--paper) 85%,transparent);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.ofp .nav-in{display:flex;align-items:center;justify-content:space-between;height:72px;gap:18px}
.ofp .brand{display:flex;align-items:center;gap:11px;font-family:var(--disp);font-weight:600;font-size:22px;color:var(--ink);letter-spacing:-.01em}
.ofp .brand .mk{width:34px;height:34px;border:1px solid var(--gold);color:var(--gold);display:grid;place-items:center;font-size:16px;border-radius:2px;background:var(--gold-bg)}
.ofp .logobox{background:var(--ink);border-radius:8px;padding:6px 11px;display:inline-flex;align-items:center}
.ofp .logobox img{height:26px;width:auto;display:block}
.ofp .nlinks{display:none;align-items:center;gap:30px}
.ofp .nlinks a{font-size:14px;color:var(--body);font-weight:500;position:relative}
.ofp .nlinks a:hover{color:var(--gold)}
.ofp .nav-r{display:flex;align-items:center;gap:12px}
.ofp .nav-r .ghostlink{display:none}
@media(min-width:940px){.ofp .nlinks{display:flex}.ofp .nav-r .ghostlink{display:inline-flex}}
.ofp .hero{position:relative;background:var(--ink);color:var(--paper);overflow:hidden}
.ofp .hero .paper-fade{position:absolute;inset:auto 0 0 0;height:120px;background:linear-gradient(transparent,var(--paper))}
.ofp .hero::after{content:"";position:absolute;inset:0;background:radial-gradient(60% 50% at 78% 12%,rgba(211,173,88,.16),transparent 60%),radial-gradient(50% 40% at 10% 90%,rgba(43,181,101,.08),transparent 60%);pointer-events:none}
.ofp .hero-in{position:relative;z-index:2;padding-block:clamp(60px,10vw,120px);max-width:880px}
.ofp .hero .eyebrow{color:var(--gold-soft)}
.ofp .hero .eyebrow::before{background:var(--gold-soft)}
.ofp .hero h1{color:var(--paper);font-size:clamp(40px,7vw,76px);font-weight:500;line-height:1.02;margin:22px 0 0;letter-spacing:-.02em}
.ofp .hero h1 em{font-style:italic;color:var(--gold-soft)}
.ofp .hero .sub{margin-top:26px;font-size:clamp(17px,2.4vw,21px);color:#e8e0cf;max-width:46ch;line-height:1.6}
.ofp .hero-cta{display:flex;flex-wrap:wrap;gap:14px;margin-top:34px}
.ofp .hero-trust{margin-top:44px;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center}
.ofp .hero-trust .t{font-size:12.5px;letter-spacing:.04em;color:#cfc6b2;display:flex;align-items:center;gap:8px}
.ofp .hero-trust .t::before{content:"\\25C6";color:var(--gold-soft);font-size:8px}
.ofp .hero-in.hero-grid{max-width:1160px;display:grid;grid-template-columns:1fr;gap:clamp(34px,5vw,60px);align-items:center}
@media(min-width:960px){.ofp .hero-in.hero-grid{grid-template-columns:1.05fr .95fr}}
.ofp .hero-micro{margin-top:16px;font-size:12.5px;color:#c9bf9f;letter-spacing:.02em}
.ofp .hero-proof{margin-top:24px;display:flex;align-items:center;gap:11px;flex-wrap:wrap;font-size:12.5px;color:#d3cab5;max-width:42ch}
.ofp .hero-proof .stars{color:var(--gold-soft);letter-spacing:2px;font-size:13px}
.ofp .hero-visual{justify-self:center;position:relative;width:min(290px,76vw)}
.ofp .hp{position:relative;width:100%;aspect-ratio:290/590;background:#0b0905;border:1px solid rgba(211,173,88,.38);border-radius:40px;padding:12px;box-shadow:0 44px 90px -34px rgba(0,0,0,.85)}
.ofp .hp .scr{height:100%;border-radius:30px;overflow:hidden;background:var(--paper);display:flex;flex-direction:column}
.ofp .hp .appvid{width:100%;height:100%;object-fit:cover;display:block;background:#0b0905}
.ofp .hp .sh{padding:30px 16px 16px;background:linear-gradient(160deg,#22351f,#0c1f14);color:#eadfbf}
.ofp .hp .sh .e{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--gold-soft)}
.ofp .hp .sh .n{font-family:var(--disp);font-size:20px;color:#fff;margin-top:3px}
.ofp .hp .sb{flex:1;padding:14px;display:flex;flex-direction:column;gap:9px;background:var(--paper)}
.ofp .hp .it{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:9px;background:var(--paper)}
.ofp .hp .it .th{width:40px;height:40px;border-radius:9px;background:linear-gradient(135deg,var(--gold-soft),var(--gold));flex:none}
.ofp .hp .it .nm{font-size:12px;font-weight:600;color:var(--ink)}
.ofp .hp .it .pr{font-size:11px;color:var(--muted)}
.ofp .hp .it .pl{margin-left:auto;width:24px;height:24px;border-radius:7px;background:var(--ink);color:var(--paper);display:grid;place-items:center;font-size:15px;flex:none}
.ofp .hp .pts{margin-top:auto;background:#16301f;color:#eadfbf;border-radius:12px;padding:11px 13px;font-size:11.5px;display:flex;align-items:center;gap:2px}
.ofp .hp .pts b{color:var(--gold-soft);font-family:var(--disp);font-size:14px}
.ofp .hfloat{position:absolute;background:var(--paper);border:1px solid var(--line-strong);border-radius:12px;box-shadow:var(--shadow);padding:10px 13px;font-size:12px;font-weight:600;color:var(--ink);display:flex;align-items:center;gap:8px;z-index:3}
.ofp .hfloat .d{width:8px;height:8px;border-radius:50%;background:var(--wa);box-shadow:0 0 0 4px rgba(28,155,82,.22)}
.ofp .hfloat.a{top:8%;left:-9%}
.ofp .hfloat.b{bottom:12%;right:-7%;color:var(--wa)}
@media(max-width:600px){.ofp .hfloat{display:none}}
.ofp .stats{background:var(--surface);border-bottom:1px solid var(--line)}
.ofp .stats-in{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--line)}
@media(min-width:760px){.ofp .stats-in{grid-template-columns:repeat(4,1fr)}}
.ofp .stat{background:var(--surface);padding:30px 18px;text-align:center}
.ofp .stat .n{font-family:var(--disp);font-size:clamp(28px,4vw,40px);font-weight:600;color:var(--ink);line-height:1}
.ofp .stat .l{font-size:12.5px;color:var(--muted);margin-top:8px;letter-spacing:.03em}
.ofp .vend{padding-block:40px;text-align:center}
.ofp .vend .cap{font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;color:var(--muted);font-weight:600}
.ofp .vend-row{margin-top:20px;display:flex;flex-wrap:wrap;justify-content:center;gap:14px 40px}
.ofp .vend-row span{font-family:var(--disp);font-size:clamp(17px,2.4vw,23px);color:var(--ink);opacity:.72;font-weight:500}
.ofp .shead{max-width:680px}
.ofp .shead.ctr{margin-inline:auto;text-align:center}
.ofp .shead h2{font-size:clamp(28px,4.4vw,46px);font-weight:500;margin-top:14px}
.ofp .shead p{margin-top:16px}
.ofp .cmp{display:grid;grid-template-columns:1fr;gap:1px;margin-top:48px;background:var(--line);border:1px solid var(--line);border-radius:4px;overflow:hidden}
@media(min-width:800px){.ofp .cmp{grid-template-columns:1fr 1fr}}
.ofp .cmp > div{background:var(--paper);padding:34px clamp(22px,3vw,40px)}
.ofp .cmp .bad{background:var(--surface)}
.ofp .cmp h3{font-size:19px;font-weight:600;display:flex;align-items:center;gap:10px}
.ofp .cmp .tag{font-family:var(--sans);font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;padding:5px 10px;border-radius:2px}
.ofp .cmp .bad .tag{background:var(--surface2);color:var(--muted)}
.ofp .cmp .good .tag{background:var(--gold);color:#1b1405}
.ofp .cmp ul{list-style:none;padding:0;margin:22px 0 0;display:flex;flex-direction:column;gap:15px}
.ofp .cmp li{display:flex;gap:13px;font-size:15px;line-height:1.5}
.ofp .mk-x,.ofp .mk-v{flex:none;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:12px;margin-top:2px}
.ofp .mk-x{background:color-mix(in srgb,#b0402f 15%,transparent);color:#b0402f}
.ofp .mk-v{background:color-mix(in srgb,var(--wa) 18%,transparent);color:var(--wa)}
.ofp .calc{background:var(--forest);color:#eadfbf;border-radius:6px;padding:clamp(28px,4vw,52px);margin-top:48px;display:grid;grid-template-columns:1fr;gap:36px;box-shadow:var(--shadow)}
@media(min-width:860px){.ofp .calc{grid-template-columns:1fr 1fr;align-items:center}}
.ofp .calc .eyebrow{color:var(--gold-soft)}.ofp .calc .eyebrow::before{background:var(--gold-soft)}
.ofp .calc h3{color:#fff;font-size:clamp(24px,3.2vw,34px);font-weight:500;margin-top:12px}
.ofp .calc .fine{color:#b8ad8f;font-size:14px;margin-top:10px}
.ofp .calc .field{margin-top:20px}
.ofp .calc label{font-size:12.5px;letter-spacing:.06em;text-transform:uppercase;color:#c9bf9f;font-weight:600;display:block;margin-bottom:8px}
.ofp .calc .inrow{display:flex;align-items:center;gap:12px}
.ofp .calc input[type=range]{flex:1;accent-color:var(--gold-soft);height:3px}
.ofp .calc .val{font-family:var(--disp);font-size:20px;color:#fff;min-width:118px;text-align:right}
.ofp .calc .out{background:rgba(255,255,255,.06);border:1px solid rgba(211,173,88,.3);border-radius:4px;padding:26px}
.ofp .calc .out .row{display:flex;justify-content:space-between;align-items:baseline;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.ofp .calc .out .row:last-child{border:0;padding-bottom:0}
.ofp .calc .out .k{font-size:14px;color:#c9bf9f}
.ofp .calc .out .v{font-family:var(--disp);font-size:clamp(20px,3vw,26px);color:#fff;font-weight:600}
.ofp .calc .out .v.loss{color:#e9a38f}
.ofp .calc .out .v.keep{color:var(--gold-soft)}
.ofp .calc .payoff{margin-top:18px;font-size:14.5px;color:#eadfbf;text-align:center;line-height:1.5}
.ofp .calc .payoff b{color:var(--gold-soft)}
.ofp .fcat{margin-top:56px}
.ofp .fcat + .fcat{margin-top:56px;padding-top:52px;border-top:1px solid var(--line)}
.ofp .fcat-h{display:flex;align-items:center;gap:14px;margin-bottom:26px}
.ofp .fcat-h .ci{width:42px;height:42px;border:1px solid var(--line-strong);border-radius:3px;display:grid;place-items:center;color:var(--gold);background:var(--gold-bg);flex:none}
.ofp .fcat-h h3{font-size:22px;font-weight:600}
.ofp .fcat-h .cn{font-family:var(--sans);font-size:12px;color:var(--muted);letter-spacing:.14em;text-transform:uppercase;font-weight:600}
.ofp .fgrid{display:grid;grid-template-columns:1fr;gap:1px;background:var(--line);border:1px solid var(--line);border-radius:4px;overflow:hidden}
@media(min-width:640px){.ofp .fgrid{grid-template-columns:1fr 1fr}}
@media(min-width:980px){.ofp .fgrid{grid-template-columns:repeat(3,1fr)}}
.ofp .fitem{background:var(--paper);padding:24px 22px;transition:background .15s ease}
.ofp .fitem:hover{background:var(--surface)}
.ofp .fitem h4{font-size:15.5px;font-weight:600;display:flex;align-items:center;gap:9px}
.ofp .fitem h4::before{content:"\\25C6";color:var(--gold);font-size:8px}
.ofp .fitem p{margin-top:9px;font-size:13.5px;color:var(--muted);line-height:1.55}
.ofp .posdemo{margin-top:48px;max-width:1040px;margin-inline:auto;border-radius:12px;overflow:hidden;border:1px solid var(--line-strong);box-shadow:var(--shadow-lift);background:#14110c}
.ofp .posvid{width:100%;height:auto;display:block}
.ofp .spot{margin-top:52px;background:var(--ink);color:var(--paper);border-radius:6px;overflow:hidden;display:grid;grid-template-columns:1fr;box-shadow:var(--shadow)}
@media(min-width:820px){.ofp .spot{grid-template-columns:1.05fr .95fr;align-items:center}}
.ofp .spot-t{padding:clamp(30px,4vw,54px)}
.ofp .spot-t .eyebrow{color:var(--gold-soft)}.ofp .spot-t .eyebrow::before{background:var(--gold-soft)}
.ofp .spot-t h3{color:#fff;font-size:clamp(24px,3.4vw,36px);font-weight:500;margin-top:14px}
.ofp .spot-t p{color:#d8cfbb;margin-top:14px}
.ofp .spot-v{background:linear-gradient(150deg,#22351f,#16301f);min-height:280px;display:grid;place-items:center;padding:36px}
.ofp .loyal{width:210px;background:rgba(255,255,255,.05);border:1px solid rgba(211,173,88,.35);border-radius:14px;padding:22px;text-align:center}
.ofp .loyal .lab{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--gold-soft)}
.ofp .loyal .pts{font-family:var(--disp);font-size:54px;color:#fff;font-weight:600;line-height:1;margin:6px 0}
.ofp .loyal .add{font-size:13px;color:var(--wa)}
.ofp .loyal .bar{height:5px;border-radius:3px;background:rgba(255,255,255,.12);margin-top:16px;overflow:hidden}
.ofp .loyal .bar b{display:block;height:100%;width:74%;background:var(--gold-soft)}
.ofp .loyal .nx{font-size:11.5px;color:#b8ad8f;margin-top:9px}
.ofp .steps{display:grid;grid-template-columns:1fr;gap:26px;margin-top:48px}
@media(min-width:800px){.ofp .steps{grid-template-columns:repeat(3,1fr)}}
.ofp .step{position:relative;padding-top:20px}
.ofp .step .sn{font-family:var(--disp);font-size:14px;color:var(--gold);letter-spacing:.1em;border-top:2px solid var(--gold);padding-top:14px;display:inline-block}
.ofp .step h4{font-size:20px;font-weight:600;margin-top:16px}
.ofp .step p{margin-top:10px;color:var(--muted);font-size:14.5px}
.ofp .tiers{display:grid;grid-template-columns:1fr;gap:20px;margin-top:48px}
@media(min-width:860px){.ofp .tiers{grid-template-columns:repeat(3,1fr)}}
.ofp .tier{background:var(--paper);border:1px solid var(--line);border-radius:5px;padding:32px 28px;display:flex;flex-direction:column}
.ofp .tier.pop{border-color:var(--gold);box-shadow:var(--shadow);position:relative}
.ofp .tier.pop::before{content:"Most Chosen";position:absolute;top:-12px;left:28px;background:var(--gold);color:#1b1405;font-family:var(--sans);font-size:10.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;padding:5px 12px;border-radius:2px}
.ofp .tier .tn{font-family:var(--disp);font-size:22px;font-weight:600}
.ofp .tier .tdesc{font-size:13px;color:var(--muted);margin-top:6px;min-height:36px}
.ofp .tier .tp{margin-top:18px;display:flex;align-items:baseline;gap:6px}
.ofp .tier .tp .amt{font-family:var(--disp);font-size:36px;font-weight:600;color:var(--ink)}
.ofp .tier .tp .per{font-size:13px;color:var(--muted)}
.ofp .tier ul{list-style:none;padding:0;margin:22px 0 26px;display:flex;flex-direction:column;gap:12px;flex:1}
.ofp .tier li{display:flex;gap:10px;font-size:14px;color:var(--body)}
.ofp .tier li .mk-v{width:18px;height:18px;font-size:11px}
.ofp .tier .btn{width:100%;justify-content:center}
.ofp .chain{margin-top:20px;border:1px solid var(--line-strong);border-radius:5px;padding:24px 28px;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;background:var(--surface)}
.ofp .chain h4{font-size:18px;font-weight:600}.ofp .chain p{font-size:13.5px;color:var(--muted);margin-top:4px}
.ofp .price-note{text-align:center;font-size:12.5px;color:var(--gold);margin-top:18px;font-weight:600}
.ofp .band{background:var(--surface);border-block:1px solid var(--line)}
.ofp .band-in{display:grid;grid-template-columns:1fr;gap:34px;align-items:center}
@media(min-width:820px){.ofp .band-in{grid-template-columns:1.1fr .9fr}}
.ofp .band h2{font-size:clamp(24px,3.4vw,36px);font-weight:500;margin-top:12px}
.ofp .band p{margin-top:14px}
.ofp .seal{justify-self:center;width:min(260px,70vw);aspect-ratio:1;border-radius:50%;border:1px solid var(--line-strong);display:grid;place-items:center;text-align:center;background:radial-gradient(circle at 50% 30%,var(--gold-bg),var(--surface));box-shadow:var(--shadow)}
.ofp .seal .st{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--gold);font-weight:700}
.ofp .seal .bg{font-family:var(--disp);font-size:46px;color:var(--ink);font-weight:600;line-height:1;margin:8px 0}
.ofp .seal .sm{font-size:12px;color:var(--muted);max-width:20ch}
.ofp .count{background:var(--ink);color:var(--paper);border-radius:6px;padding:clamp(30px,4vw,48px);margin-top:48px;text-align:center}
.ofp .count .eyebrow{color:var(--gold-soft);justify-content:center}.ofp .count .eyebrow::before{background:var(--gold-soft)}
.ofp .count h3{color:#fff;font-size:clamp(22px,3.2vw,32px);font-weight:500;margin-top:12px}
.ofp .cd{display:flex;justify-content:center;gap:14px;margin-top:26px}
.ofp .cd .u{min-width:72px}
.ofp .cd .u .d{font-family:var(--disp);font-size:clamp(30px,5vw,46px);color:var(--gold-soft);font-weight:600;line-height:1;background:rgba(255,255,255,.05);border:1px solid rgba(211,173,88,.3);border-radius:4px;padding:14px 8px}
.ofp .cd .u .ul{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#b8ad8f;margin-top:8px}
.ofp .faq{max-width:800px;margin:48px auto 0}
.ofp details{border-bottom:1px solid var(--line);padding:6px 4px}
.ofp summary{cursor:pointer;list-style:none;font-family:var(--disp);font-size:17.5px;font-weight:500;color:var(--ink);padding:18px 0;display:flex;justify-content:space-between;gap:18px;align-items:baseline}
.ofp summary::-webkit-details-marker{display:none}
.ofp summary::after{content:"+";font-family:var(--sans);font-size:22px;color:var(--gold);font-weight:300;line-height:1}
.ofp details[open] summary::after{content:"\\2013"}
.ofp details p{padding:0 0 20px;color:var(--muted);font-size:15px;line-height:1.65;max-width:68ch}
.ofp .final{text-align:center;background:var(--forest);color:#eadfbf;border-radius:6px;padding:clamp(40px,7vw,80px);margin-block:clamp(48px,7vw,80px);position:relative;overflow:hidden;box-shadow:var(--shadow)}
.ofp .final::after{content:"";position:absolute;inset:0;background:radial-gradient(60% 80% at 50% 0%,rgba(211,173,88,.18),transparent 60%)}
.ofp .final > *{position:relative}
.ofp .final .eyebrow{color:var(--gold-soft);justify-content:center}.ofp .final .eyebrow::before{background:var(--gold-soft)}
.ofp .final h2{color:#fff;font-size:clamp(30px,5vw,56px);font-weight:500;margin-top:16px;letter-spacing:-.02em}
.ofp .final p{color:#d8cfbb;margin-top:16px;font-size:17px;max-width:48ch;margin-inline:auto}
.ofp .final .hero-cta{justify-content:center;margin-top:30px}
.ofp footer{border-top:1px solid var(--line);background:var(--surface);padding-block:48px 32px}
.ofp .foot{display:grid;grid-template-columns:1fr 1fr;gap:30px 24px}
@media(min-width:700px){.ofp .foot{grid-template-columns:repeat(3,1fr)}}
@media(min-width:1000px){.ofp .foot{grid-template-columns:2.2fr 1fr 1.15fr 1.25fr 1fr 1fr}}
.ofp .foot .fbrand{grid-column:1/-1}
@media(min-width:1000px){.ofp .foot .fbrand{grid-column:auto}}
.ofp .fcontact{margin-top:16px;display:flex;flex-direction:column;gap:9px;font-size:13.5px}
.ofp .fcontact a{color:var(--body)}.ofp .fcontact a:hover{color:var(--gold)}
.ofp .foot .fd{color:var(--muted);font-size:14px;margin-top:14px;max-width:36ch;line-height:1.6}
.ofp .fcol h5{font-family:var(--sans);font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);font-weight:700}
.ofp .fcol a{display:block;font-size:14.5px;color:var(--body);margin-top:12px}
.ofp .fcol a:hover{color:var(--gold)}
.ofp .foot-b{margin-top:38px;padding-top:22px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px 20px;justify-content:space-between;font-size:12.5px;color:var(--muted)}
.ofp .wa-ic{width:16px;height:16px}
`;

const MARKUP = `
<div class="announce">0% commission \u00b7 Free done-for-you setup \u00b7 <b>Live the same day</b></div>

<header class="nav">
  <div class="wrap nav-in">
    <a class="brand" href="#top"><span class="logobox"><img src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png" alt="OrderFlow"/></span></a>
    <nav class="nlinks">
      <a href="#why">Why us</a><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
    </nav>
    <div class="nav-r">
      <a class="btn btn-ghost ghostlink" href="/VendorOnboarding" style="padding:11px 18px;font-size:14px">Get started</a>
      <a class="btn btn-gold" href="https://wa.me/923006722673" target="_blank" rel="noopener" style="padding:11px 20px;font-size:14px">WhatsApp</a>
    </div>
  </div>
</header>

<main id="top">
  <section class="hero">
    <div class="wrap hero-in hero-grid">
      <div class="hero-copy min0">
        <span class="eyebrow">0% commission \u00b7 for Pakistani restaurants</span>
        <h1>Own your orders.<br>Keep <em>every rupee</em>.</h1>
        <p class="sub">Launch your own branded ordering app, website and POS \u2014 we build it for you <b>free</b>, and you're live the same day. Every payment lands straight in your account.</p>
        <div class="hero-cta">
          <a class="btn btn-gold btn-lg" href="https://wa.me/923006722673?text=Hi%20OrderFlow%2C%20I%20want%20my%20own%20restaurant%20app" target="_blank" rel="noopener">
            <svg class="wa-ic" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163a11.87 11.87 0 01-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.82 11.82 0 018.413 3.488 11.82 11.82 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24z"/></svg>
            Start on WhatsApp \u2014 it's free
          </a>
          <a class="btn btn-ghost btn-lg" href="#why" style="color:#f4eedf;border-color:rgba(211,173,88,.5)">Calculate your savings</a>
        </div>
        <div class="hero-micro">Free done-for-you setup \u00b7 Live today \u00b7 No card needed</div>
        <div class="hero-proof">
          <span class="stars">\u2605\u2605\u2605\u2605\u2605</span>
          <span>Restaurants already live \u2014 Caf\u00e9 d'bono, Cravings, Grace Pizza &amp; more</span>
        </div>
      </div>
      <div class="hero-visual">
        <div class="hfloat a"><span class="d"></span>New order \u00b7 Rs 1,450</div>
        <div class="hfloat b">\u2605 +145 points</div>
        <div class="hp">
          <div class="scr">
            <video class="appvid" autoplay muted loop playsinline preload="metadata" poster="https://res.cloudinary.com/swzqa4hl/video/upload/so_0/v1798897869/orderflow-app-demo.jpg"><source src="https://res.cloudinary.com/swzqa4hl/video/upload/v1798897869/orderflow-app-demo.mp4" type="video/mp4"></video>
          </div>
        </div>
      </div>
    </div>
    <div class="paper-fade"></div>
  </section>

  <section class="stats">
    <div class="wrap" style="padding:0">
      <div class="stats-in">
        <div class="stat"><div class="n">0%</div><div class="l">Commission, ever</div></div>
        <div class="stat"><div class="n">Same&nbsp;day</div><div class="l">From signup to live</div></div>
        <div class="stat"><div class="n">5</div><div class="l">Local payment rails</div></div>
        <div class="stat"><div class="n">27+</div><div class="l">Features included</div></div>
      </div>
    </div>
  </section>

  <section class="vend wrap">
    <div class="cap">Already live on OrderFlow</div>
    <div class="vend-row">
      <span>Caf\u00e9 d'bono</span><span>Cravings</span><span>Grace Pizza</span><span>Paprika</span>
      <span>Muff-Inns</span><span>Foodies Cafe</span><span>Bonfire</span>
    </div>
    <p style="margin-top:18px;font-size:13.5px;color:var(--muted)">Live across Rahim Yar Khan, Multan, Bahawalpur, Khanpur &amp; Ghotki \u2014 menus built free, live the same day.</p>
  </section>
  <div class="wrap"><hr class="hair"></div>

  <section class="sec" id="why">
    <div class="wrap">
      <div class="shead ctr">
        <span class="eyebrow ctr">The problem</span>
        <h2>You do the cooking. The delivery apps take the profit.</h2>
        <p class="lead">Every order through the aggregators hands away a slice of your margin \u2014 and the customer, their number, and any way to bring them back. On a Rs 800 order, that commission can be more than you made on the food. You're not running your restaurant; you're renting your customers.</p>
      </div>
      <div class="cmp">
        <div class="bad">
          <h3><span class="tag">The aggregators</span></h3>
          <ul>
            <li><span class="mk-x">\u2715</span><span>A commission skimmed from <b>every order</b> \u2014 often more than your profit on small tickets.</span></li>
            <li><span class="mk-x">\u2715</span><span>Their customer, not yours \u2014 no numbers, no data, no way back.</span></li>
            <li><span class="mk-x">\u2715</span><span>One logo in a crowded list, undercut by the shop next door.</span></li>
            <li><span class="mk-x">\u2715</span><span>No loyalty, no marketing, no brand of your own.</span></li>
          </ul>
        </div>
        <div class="good">
          <h3><span class="tag">Your own app</span></h3>
          <ul>
            <li><span class="mk-v">\u2713</span><span><b>0% commission.</b> One flat yearly fee \u2014 you keep every rupee.</span></li>
            <li><span class="mk-v">\u2713</span><span>Paid <b>straight to your account</b> \u2014 JazzCash, EasyPaisa, Raast, COD.</span></li>
            <li><span class="mk-v">\u2713</span><span>Every customer and order history is <b>yours to keep</b> and market to.</span></li>
            <li><span class="mk-v">\u2713</span><span>Loyalty, WhatsApp ordering and delivery \u2014 all under your name.</span></li>
          </ul>
        </div>
      </div>

      <div class="calc">
        <div class="min0">
          <span class="eyebrow">The real cost</span>
          <h3>See what the aggregators take from you</h3>
          <p class="fine">Slide your numbers. The commission you're giving away each year usually dwarfs a whole year of OrderFlow.</p>
          <div class="field">
            <label>Orders per month</label>
            <div class="inrow"><input id="ord" type="range" min="50" max="3000" step="50" value="600"><span class="val" id="ordV">600</span></div>
          </div>
          <div class="field">
            <label>Average order value</label>
            <div class="inrow"><input id="aov" type="range" min="300" max="5000" step="100" value="1200"><span class="val" id="aovV">Rs 1,200</span></div>
          </div>
          <div class="field">
            <label>Aggregator commission</label>
            <div class="inrow"><input id="com" type="range" min="10" max="35" step="1" value="25"><span class="val" id="comV">25%</span></div>
          </div>
        </div>
        <div class="min0">
          <div class="out">
            <div class="row"><span class="k">Lost to commission / year</span><span class="v loss" id="loss">Rs 0</span></div>
            <div class="row"><span class="k">You keep with OrderFlow</span><span class="v keep" id="keep">Rs 0</span></div>
            <div class="row"><span class="k">OrderFlow All-in-One / year</span><span class="v">Rs 35,000</span></div>
          </div>
          <p class="payoff" id="payoff"></p>
        </div>
      </div>
    </div>
  </section>

  <section class="sec" id="features" style="background:var(--surface);border-block:1px solid var(--line)">
    <div class="wrap">
      <div class="shead ctr">
        <span class="eyebrow ctr">The solution</span>
        <h2>Your own system \u2014 everything the aggregators won't give you</h2>
        <p class="lead">One platform, under your brand, from the customer's first tap to the kitchen, the rider and the FBR invoice. You keep the customer, you keep the data, and you keep 100% of the money.</p>
      </div>

      <div class="fcat">
        <div class="fcat-h"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 18h6"/></svg></span><div><div class="cn">01 \u00b7 Storefront</div><h3>Ordering &amp; storefront</h3></div></div>
        <div class="fgrid">
          <div class="fitem"><h4>Online Ordering</h4><p>Pickup, delivery and dine-in with real-time tracking and WhatsApp checkout built in.</p></div>
          <div class="fitem"><h4>Mobile App (PWA)</h4><p>A branded app customers install from your link \u2014 works offline, feels native, carries your brand.</p></div>
          <div class="fitem"><h4>iOS / Android App</h4><p>Publish native apps to the App Store and Google Play under your restaurant's name.</p></div>
          <div class="fitem"><h4>Design Studio</h4><p>Colours, fonts, layouts and templates you control \u2014 design your app without code.</p></div>
          <div class="fitem"><h4>Digital Menu &amp; QR</h4><p>Beautiful QR menus customers scan to browse and order instantly.</p></div>
          <div class="fitem"><h4>TableSide Ordering</h4><p>A QR on every table \u2014 guests browse, order and pay from their phone.</p></div>
          <div class="fitem"><h4>Kiosk Ordering</h4><p>Self-service kiosk mode lets customers place and pay for their own orders on-screen.</p></div>
          <div class="fitem"><h4>WhatsApp Ordering</h4><p>Customers browse, order and check out entirely over WhatsApp \u2014 no download needed.</p></div>
        </div>
      </div>

      <div class="fcat">
        <div class="fcat-h"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg></span><div><div class="cn">02 \u00b7 Counter</div><h3>Point of sale &amp; kitchen</h3></div></div>
        <div class="fgrid">
          <div class="fitem"><h4>POS System</h4><p>Ring up counter sales fast, with barcode scanning and receipt printing.</p></div>
          <div class="fitem"><h4>FBR-Integrated POS &amp; Tax Invoicing</h4><p>FBR-certified real-time digital invoicing \u2014 each vendor files under its own credentials. Provincial authorities supported too (PRA Punjab, with SRB, KPRA, BRA to follow).</p></div>
          <div class="fitem"><h4>Kitchen Display</h4><p>Route tickets to the right kitchen sections and track prep status in real time.</p></div>
          <div class="fitem"><h4>Token Management &amp; Display</h4><p>Auto-generate order tokens and show a live queue display for pickup and counter.</p></div>
          <div class="fitem"><h4>Table Management</h4><p>Manage tables, assign staff and turn tables faster with live status tracking.</p></div>
        </div>
      </div>

      <div class="fcat">
        <div class="fcat-h"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/></svg></span><div><div class="cn">03 \u00b7 Money</div><h3>Payments &amp; finance</h3></div></div>
        <div class="fgrid">
          <div class="fitem"><h4>Zero Commission</h4><p>0% on every order \u2014 payments go straight into your own account.</p></div>
          <div class="fitem"><h4>Local Payment Rails</h4><p>JazzCash, EasyPaisa, Raast, bank transfer and cash on delivery \u2014 plus PayFast for automated cards.</p></div>
          <div class="fitem"><h4>Invoicing &amp; Accounting</h4><p>Generate invoices, track income and expenses, and export financial reports.</p></div>
          <div class="fitem"><h4>Gift Cards</h4><p>Issue, track and redeem digital gift cards customers apply at checkout.</p></div>
          <div class="fitem"><h4>Rider Cash Reconciliation</h4><p>Track cash collected by riders and reconcile against orders effortlessly.</p></div>
        </div>
      </div>

      <div class="fcat">
        <div class="fcat-h"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="7" r="3"/><path d="M5 21v-2a7 7 0 0114 0v2"/></svg></span><div><div class="cn">04 \u00b7 Growth</div><h3>Growth &amp; loyalty</h3></div></div>
        <div class="fgrid">
          <div class="fitem"><h4>Loyalty Program</h4><p>Reward repeat customers with points, tiers and redeemable rewards \u2014 live on their phone.</p></div>
          <div class="fitem"><h4>Customer CRM</h4><p>Build customer profiles, track order history and grow repeat business.</p></div>
          <div class="fitem"><h4>Marketing</h4><p>Run WhatsApp campaigns, coupons and promotions to drive repeat orders.</p></div>
          <div class="fitem"><h4>Coupons &amp; Promos</h4><p>Create discount codes, percentage deals and limited-time promotions.</p></div>
          <div class="fitem"><h4>Customer Reviews</h4><p>Collect ratings and reviews to build trust and improve your service.</p></div>
        </div>
      </div>

      <div class="fcat">
        <div class="fcat-h"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 3v18h18"/><path d="M7 14l3-4 3 3 4-6"/></svg></span><div><div class="cn">05 \u00b7 Control</div><h3>Operations &amp; insight</h3></div></div>
        <div class="fgrid">
          <div class="fitem"><h4>Vendor Dashboard</h4><p>Run the whole restaurant from one dashboard \u2014 orders, menu, staff, delivery, analytics.</p></div>
          <div class="fitem"><h4>Analytics &amp; Reports</h4><p>Insights into sales, popular items, peak hours and customer behaviour.</p></div>
          <div class="fitem"><h4>Inventory Management</h4><p>Track stock, get low-stock alerts and auto-generate purchase orders.</p></div>
          <div class="fitem"><h4>Staff Management</h4><p>Roles, shifts, GPS clock-in attendance and payroll.</p></div>
          <div class="fitem"><h4>Integrations</h4><p>WhatsApp, Google Maps, Google Drive and Firebase push \u2014 plus local payment rails.</p></div>
        </div>
      </div>

      <div class="fcat">
        <div class="fcat-h"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 11l2-6h14l2 6"/><path d="M5 11v8h14v-8"/><circle cx="8.5" cy="19" r="1.5"/><circle cx="15.5" cy="19" r="1.5"/></svg></span><div><div class="cn">06 \u00b7 Delivery</div><h3>Delivery</h3></div></div>
        <div class="fgrid">
          <div class="fitem"><h4>Delivery Management</h4><p>Assign riders, track deliveries live and calculate fees by distance or zone. Bykea &amp; pandago built in.</p></div>
          <div class="fitem"><h4>Delivery Zones</h4><p>Define delivery areas by radius or custom polygon, with dynamic fee rules.</p></div>
          <div class="fitem"><h4>Your Own Riders</h4><p>Run your own delivery team alongside Bykea and pandago, with cash-on-delivery handling.</p></div>
        </div>
      </div>
    </div>
  </section>

  <section class="sec" id="pos">
    <div class="wrap">
      <div class="shead ctr">
        <span class="eyebrow ctr">See it in action</span>
        <h2>Your counter, start to finish</h2>
        <p class="lead">From opening the till to the customer watching their points land on their own phone \u2014 the whole POS flow, on one screen.</p>
      </div>
      <div class="posdemo">
        <video class="posvid" autoplay muted loop playsinline preload="metadata" poster="https://res.cloudinary.com/swzqa4hl/video/upload/so_0/v1798902700/orderflow-pos-demo_1.jpg"><source src="https://res.cloudinary.com/swzqa4hl/video/upload/v1798902700/orderflow-pos-demo_1.mp4" type="video/mp4"></video>
      </div>
    </div>
  </section>

  <section class="sec" id="kitchen" style="padding-top:0">
    <div class="wrap">
      <div class="shead ctr">
        <span class="eyebrow ctr">In the kitchen</span>
        <h2>Orders flow straight to the line</h2>
        <p class="lead">New orders hit the Kitchen Display instantly \u2014 your team marks each item ready and bumps the ticket when it's done. No paper tickets, no missed orders.</p>
      </div>
      <div class="posdemo">
        <video class="posvid" autoplay muted loop playsinline preload="metadata" poster="https://res.cloudinary.com/swzqa4hl/video/upload/so_0/v1798903984/orderflow-kitchen-demo.jpg"><source src="https://res.cloudinary.com/swzqa4hl/video/upload/v1798903984/orderflow-kitchen-demo.mp4" type="video/mp4"></video>
      </div>
    </div>
  </section>

  <section class="sec" style="padding-bottom:0">
    <div class="wrap">
      <div class="spot">
        <div class="spot-t">
          <span class="eyebrow">A world first</span>
          <h3>Your customer's phone becomes the display</h3>
          <p>With the integrated POS, the order and the customer's loyalty points update live on their own phone as they pay \u2014 turning every checkout into a reason to come back.</p>
        </div>
        <div class="spot-v">
          <div class="loyal">
            <div class="lab">Your points</div>
            <div class="pts">1,240</div>
            <div class="add">+195 added just now</div>
            <div class="bar"><b></b></div>
            <div class="nx">55 points to your next reward</div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="sec">
    <div class="wrap">
      <div class="shead ctr">
        <span class="eyebrow ctr">Done for you</span>
        <h2>Live the same day \u2014 you don't lift a finger</h2>
        <p class="lead">No menus to type, no photos to upload. Send us what you have and we build the whole thing, free.</p>
      </div>
      <div class="steps">
        <div class="step"><span class="sn">01</span><h4>Send your menu</h4><p>A photo, a PDF, or just your Foodpanda page \u2014 whatever you have. We take it from there.</p></div>
        <div class="step"><span class="sn">02</span><h4>We build it, free</h4><p>Your branded app, website and menu \u2014 designed, loaded and ready, usually the same day.</p></div>
        <div class="step"><span class="sn">03</span><h4>Share &amp; earn</h4><p>Post your link on WhatsApp and Instagram. Orders come in, and you keep 100%.</p></div>
      </div>
    </div>
  </section>

  <section class="band">
    <div class="wrap sec band-in" style="padding-block:clamp(56px,7vw,96px)">
      <div>
        <span class="eyebrow">Built for compliance</span>
        <h2>FBR-certified, and ready for your province</h2>
        <p class="lead">OrderFlow is one of the few restaurant platforms with real-time FBR Digital Invoicing built in \u2014 each vendor filing under its own credentials \u2014 with provincial tax authorities (PRA Punjab next, then SRB, KPRA, BRA) on the roadmap. Stay compliant without a second system.</p>
      </div>
      <div class="seal">
        <div>
          <div class="st">Certified</div>
          <div class="bg">FBR</div>
          <div class="sm">Real-time digital invoicing, per vendor</div>
        </div>
      </div>
    </div>
  </section>

  <section class="sec" id="pricing">
    <div class="wrap">
      <div class="shead ctr">
        <span class="eyebrow ctr">Honest pricing</span>
        <h2>One flat fee. No commission, ever.</h2>
        <p class="lead">Free done-for-you setup. Live the same day. Cancel anytime.</p>
      </div>
      <div class="tiers">
        <div class="tier">
          <div class="tn">Starter</div>
          <div class="tdesc">Home kitchens, food carts &amp; new restaurants</div>
          <div class="tp"><span class="amt">PKR 15,000</span><span class="per">/ year</span></div>
          <ul>
            <li><span class="mk-v">\u2713</span>Branded app (PWA + Play Store)</li>
            <li><span class="mk-v">\u2713</span>WhatsApp ordering</li>
            <li><span class="mk-v">\u2713</span>Design Studio</li>
            <li><span class="mk-v">\u2713</span>0% commission</li>
          </ul>
          <a class="btn btn-ghost" href="/VendorOnboarding">Get started</a>
        </div>
        <div class="tier pop">
          <div class="tn">Standard</div>
          <div class="tdesc">Growing restaurants that want it all</div>
          <div class="tp"><span class="amt">PKR 25,000</span><span class="per">/ year</span></div>
          <ul>
            <li><span class="mk-v">\u2713</span>Everything in Starter</li>
            <li><span class="mk-v">\u2713</span>Your own website + app</li>
            <li><span class="mk-v">\u2713</span>JazzCash, EasyPaisa, Raast &amp; COD</li>
            <li><span class="mk-v">\u2713</span>Loyalty, gift cards &amp; coupons</li>
            <li><span class="mk-v">\u2713</span>Bykea &amp; pandago delivery</li>
          </ul>
          <a class="btn btn-gold" href="https://wa.me/923006722673" target="_blank" rel="noopener">Start on WhatsApp</a>
        </div>
        <div class="tier">
          <div class="tn">All-in-One</div>
          <div class="tdesc">Full stack \u2014 POS, FBR &amp; marketing</div>
          <div class="tp"><span class="amt">PKR 35,000</span><span class="per">/ year</span></div>
          <ul>
            <li><span class="mk-v">\u2713</span>Everything in Standard</li>
            <li><span class="mk-v">\u2713</span>POS with live customer display</li>
            <li><span class="mk-v">\u2713</span>FBR-integrated invoicing</li>
            <li><span class="mk-v">\u2713</span>WhatsApp marketing</li>
            <li><span class="mk-v">\u2713</span>Priority support</li>
          </ul>
          <a class="btn btn-ghost" href="/VendorOnboarding">Get started</a>
        </div>
      </div>
      <div class="chain">
        <div class="min0"><h4>Running a chain or multi-brand group?</h4><p>One app across every branch, one loyalty wallet chain-wide, a central HQ dashboard.</p></div>
        <a class="btn btn-ink" href="https://wa.me/923006722673" target="_blank" rel="noopener">Talk to us</a>
      </div>

      <div class="count">
        <span class="eyebrow">Launch offer</span>
        <h3>Onboard this month and we build everything free</h3>
        <div class="cd" id="cd">
          <div class="u"><div class="d" id="cd-d">00</div><div class="ul">Days</div></div>
          <div class="u"><div class="d" id="cd-h">00</div><div class="ul">Hours</div></div>
          <div class="u"><div class="d" id="cd-m">00</div><div class="ul">Mins</div></div>
          <div class="u"><div class="d" id="cd-s">00</div><div class="ul">Secs</div></div>
        </div>
      </div>
    </div>
  </section>

  <section class="sec" style="background:var(--surface);border-block:1px solid var(--line)">
    <div class="wrap">
      <div class="shead ctr"><span class="eyebrow ctr">Questions</span><h2>Everything you're wondering</h2></div>
      <div class="faq">
        <details open><summary>How much commission does OrderFlow take?</summary><p>Zero. You pay a flat yearly fee and keep 100% of every order \u2014 payments go straight into your own account.</p></details>
        <details><summary>Which payment methods are supported?</summary><p>JazzCash, EasyPaisa, Raast, bank transfer and cash on delivery \u2014 plus PayFast for automated card/wallet payments. Customers pay you directly and you confirm from your dashboard.</p></details>
        <details><summary>Do you set up my menu?</summary><p>Yes \u2014 we build your full menu for you, free, from whatever you send us (even your Foodpanda page), and your app can be live the same day.</p></details>
        <details><summary>Is there a free trial?</summary><p>Yes. Paid plans come with a 30-day free trial \u2014 no card required. Yearly subscriptions also include a free custom domain.</p></details>
        <details><summary>Can customers order on WhatsApp?</summary><p>Yes. Customers can browse your menu and place their order entirely over WhatsApp \u2014 it lands in your dashboard as a pending order.</p></details>
        <details><summary>Does OrderFlow include a POS?</summary><p>Yes. The All-in-One package includes a POS with counter sales, barcode scanning, receipt printing, and FBR-integrated tax invoicing.</p></details>
        <details><summary>Do you support delivery?</summary><p>Yes \u2014 delivery dispatch through Bykea and pandago, plus your own riders, live tracking, delivery zones by radius or polygon, and cash on delivery.</p></details>
        <details><summary>Can I build a mobile app for my restaurant?</summary><p>Yes. Standard and above include an installable PWA; All-in-One also supports publishing native Android/iOS apps under your own brand.</p></details>
        <details><summary>Can I run more than one branch?</summary><p>Yes. One app covers every branch, customers pick their location, and one loyalty wallet works across them all.</p></details>
        <details><summary>Can I cancel anytime?</summary><p>Yes \u2014 cancel anytime with no hidden fees. You keep access to the end of your billing period and can always export your data.</p></details>
      </div>
    </div>
  </section>

  <section class="wrap" id="demo">
    <div class="final">
      <span class="eyebrow">Your move</span>
      <h2>Your app can be live before tonight's dinner rush</h2>
      <p>Send us your menu on WhatsApp now. We build everything for you free, you're live the same day, and you start keeping 100% of every order \u2014 no card, no commitment, cancel anytime.</p>
      <div class="hero-cta">
        <a class="btn btn-gold btn-lg" href="https://wa.me/923006722673?text=Hi%20OrderFlow%2C%20I%27d%20like%20to%20launch%20my%20app" target="_blank" rel="noopener">
          <svg class="wa-ic" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163a11.87 11.87 0 01-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.82 11.82 0 018.413 3.488 11.82 11.82 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24z"/></svg>
          Start on WhatsApp
        </a>
        <a class="btn btn-ghost btn-lg" style="color:#eadfbf;border-color:rgba(211,173,88,.5)" href="/VendorOnboarding">Get started yourself</a>
      </div>
    </div>
  </section>
</main>

<footer>
  <div class="wrap">
    <div class="foot">
      <div class="fbrand">
        <a class="brand" href="#top"><span class="logobox"><img src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png" alt="OrderFlow"/></span></a>
        <p class="fd">Empowering restaurants with their own branded ordering app, website and POS \u2014 0% commission.</p>
        <div class="fcontact">
          <a href="https://wa.me/923006722673" target="_blank" rel="noopener">WhatsApp \u00b7 0300 6722673</a>
          <a href="mailto:info@orderz.pk">info@orderz.pk</a>
        </div>
      </div>
      <div class="fcol">
        <h5>Product</h5>
        <a href="/Features">Features</a>
        <a href="/Pricing">Pricing</a>
        <a href="/lifetime-subscription">Lifetime subscription</a>
        <a href="/gloriafood-alternative">Switch from GloriaFood</a>
        <a href="/ComparisonPage">All comparisons</a>
        <a href="/AppDownloads">App downloads</a>
      </div>
      <div class="fcol">
        <h5>Solutions</h5>
        <a href="/canada">Canada</a>
        <a href="/pakistan">Pakistan</a>
        <a href="/CaseStudyRestaurant">Case study \u2014 Restaurant</a>
        <a href="/CaseStudyCafe">Case study \u2014 Cafe</a>
        <a href="/CaseStudyHomeChef">Case study \u2014 Home chef</a>
        <a href="/CaseStudyFoodTruck">Case study \u2014 Food truck</a>
      </div>
      <div class="fcol">
        <h5>Comparisons</h5>
        <a href="/compare/orderflow-vs-better-resto">OrderFlow vs Better Resto</a>
        <a href="/compare/orderflow-vs-eatapp">OrderFlow vs Eatapp</a>
        <a href="/compare/orderflow-vs-sociavore">OrderFlow vs Sociavore</a>
        <a href="/compare/orderflow-vs-ordrz-pk">OrderFlow vs Ordrz.pk</a>
        <a href="/compare/orderflow-vs-onlineorder-pk">OrderFlow vs onlineorder.pk</a>
        <a href="/compare/orderflow-vs-restolab">OrderFlow vs Restolab</a>
        <a href="/compare/orderflow-vs-owner">OrderFlow vs Owner.com</a>
        <a href="/compare/orderflow-vs-olo">OrderFlow vs Olo.com</a>
        <a href="/compare/orderflow-vs-menufly">OrderFlow vs Menufly</a>
        <a href="/compare/orderflow-vs-square">OrderFlow vs Square</a>
      </div>
      <div class="fcol">
        <h5>Company</h5>
        <a href="/About">About</a>
        <a href="/FAQ">FAQ</a>
        <a href="/SupportCenter">Support Center</a>
        <a href="/SupportAssistant">Support Assistant</a>
      </div>
      <div class="fcol">
        <h5>Legal</h5>
        <a href="/TermsAndConditions">Terms &amp; Conditions</a>
        <a href="/PrivacyPolicy">Privacy Policy</a>
        <a href="/AccountDeletion">Account Deletion</a>
        <a href="/PCICompliance">PCI Compliance</a>
      </div>
    </div>
    <div class="foot-b"><span>\u00a9 2027 OrderFlow. All rights reserved.</span><span>OrderFlow is at orderz.pk</span></div>
  </div>
</footer>
`;

export default function Home() {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const q = (sel) => root.querySelector(sel);

    // Smooth-scroll for in-page hash links
    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (!id || id.length < 2) return;
      const el = root.querySelector(id);
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    root.addEventListener('click', onClick);

    // Commission calculator
    const ord = q('#ord'), aov = q('#aov'), com = q('#com');
    const PKR = (n) => 'Rs ' + Math.round(n).toLocaleString('en-PK');
    const PLAN = 35000;
    const calc = () => {
      if (!ord) return;
      const o = +ord.value, a = +aov.value, c = +com.value / 100;
      q('#ordV').textContent = o.toLocaleString('en-PK');
      q('#aovV').textContent = PKR(a);
      q('#comV').textContent = com.value + '%';
      const yearly = o * a * 12, loss = yearly * c;
      q('#loss').textContent = PKR(loss);
      q('#keep').textContent = PKR(yearly);
      const days = PLAN / (loss / 365);
      q('#payoff').innerHTML = loss <= PLAN
        ? 'OrderFlow costs less than a year of what you lose to commission.'
        : 'You lose <b>' + (loss / PLAN).toFixed(1) + '\u00d7</b> the price of OrderFlow to commission every year \u2014 it pays for itself in about <b>' + Math.max(1, Math.round(days)) + ' days</b>.';
    };
    [ord, aov, com].forEach((el) => el && el.addEventListener('input', calc));
    calc();

    // Launch-offer countdown (to the first of next month)
    const target = new Date();
    target.setMonth(target.getMonth() + 1, 1);
    target.setHours(0, 0, 0, 0);
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
      if (!q('#cd-d')) return;
      const s = Math.max(0, Math.floor((target - new Date()) / 1000));
      q('#cd-d').textContent = pad(Math.floor(s / 86400));
      q('#cd-h').textContent = pad(Math.floor((s % 86400) / 3600));
      q('#cd-m').textContent = pad(Math.floor((s % 3600) / 60));
      q('#cd-s').textContent = pad(s % 60);
    };
    tick();
    const iv = setInterval(tick, 1000);

    return () => {
      root.removeEventListener('click', onClick);
      [ord, aov, com].forEach((el) => el && el.removeEventListener('input', calc));
      clearInterval(iv);
    };
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="ofp" ref={rootRef} dangerouslySetInnerHTML={{ __html: MARKUP }} />
    </>
  );
}