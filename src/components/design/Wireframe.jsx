import React from 'react';

// Small wireframe thumbnails for the layout-variant radio groups. Each renders
// a 100%×52px mini of the option using the vendor's live palette so a vendor
// SEES the variant instead of reading "circle_overlap". Pure presentational.

const P = (c) => c.primary || '#3B82F6';
const A = (c) => c.accent || '#F59E0B';
const BG = (c) => c.background || '#FFFFFF';
const CARD = (c) => c.card || '#FFFFFF';
const HDR = (c) => c.header_bg || '#E5E7EB';
const TXT = (c) => c.header_text || '#111827';
const LINE = '#d1d5db';
const SUB = '#9ca3af';

const frameStyle = (bg) => ({
  width: '100%', height: 52, background: bg, borderRadius: 6,
  border: '1px solid #e5e7eb', padding: 4, display: 'flex',
  flexDirection: 'column', gap: 3, overflow: 'hidden',
});

const Bar = ({ h = 6, w = '100%', color = LINE, r = 2, style }) =>
  <div style={{ height: h, width: w, background: color, borderRadius: r, ...style }} />;
const Box = ({ w, h, color, r = 3, style }) =>
  <div style={{ width: w, height: h, background: color, borderRadius: r, ...style }} />;
const Circle = ({ size, color, style }) =>
  <div style={{ width: size, height: size, background: color, borderRadius: '50%', ...style }} />;

export default function Wireframe({ token, option, colors = {} }) {
  const p = P(colors), a = A(colors), bg = BG(colors), card = CARD(colors), hdr = HDR(colors), txt = TXT(colors);
  const F = (children, b = bg) => <div style={frameStyle(b)}>{children}</div>;

  switch (`${token}:${option}`) {
    // ── hero_style ──
    case 'layout_hero_style:classic':
      return F(<div style={{ height: 20, background: hdr, borderRadius: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}><Circle size={10} color={p} /><Bar h={4} w={28} color={txt} /></div>);
    case 'layout_hero_style:photo':
      return F(<><div style={{ height: 30, borderRadius: 3, background: `linear-gradient(135deg, ${p}, ${a})` }} /><Bar h={4} w={20} color={txt} /></>);
    case 'layout_hero_style:solid_band':
      return F(<div style={{ height: 28, borderRadius: 3, background: p }} />);
    case 'layout_hero_style:gradient':
      return F(<div style={{ height: 28, borderRadius: 3, background: `linear-gradient(90deg, ${p}, ${a})` }} />);
    case 'layout_hero_style:split':
      return F(<div style={{ flex: 1, display: 'flex', gap: 4 }}><div style={{ width: '45%', background: `linear-gradient(135deg, ${p}, ${a})`, borderRadius: 3 }} /><div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3 }}><Bar h={5} w="80%" color={txt} /><Bar h={3} w="60%" color={SUB} /></div></div>);
    case 'layout_hero_style:minimal':
      return F(<><Bar h={3} w="100%" color={LINE} /><div style={{ marginTop: 8 }}><Bar h={5} w={24} color={txt} /></div></>);

    // ── logo_style ──
    case 'layout_logo_style:classic':
      return F(<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 6 }}><Circle size={16} color={p} style={{ border: '2px solid #fff' }} /><Bar h={4} w={26} color={txt} style={{ marginTop: 3 }} /></div>);
    case 'layout_logo_style:square_tile':
      return F(<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 4 }}><Box w={18} h={18} color={p} r={4} /><Bar h={4} w={24} color={txt} style={{ marginTop: 3 }} /></div>);
    case 'layout_logo_style:circle_overlap':
      return F(<><div style={{ height: 16, background: hdr, borderRadius: 3 }} /><div style={{ display: 'flex', justifyContent: 'center', marginTop: -8 }}><Circle size={18} color={p} style={{ border: '2px solid #fff' }} /></div></>);
    case 'layout_logo_style:inline_small':
      return F(<div style={{ display: 'flex', alignItems: 'center', gap: 6, height: '100%' }}><Circle size={12} color={p} /><Bar h={5} w={30} color={txt} /></div>);
    case 'layout_logo_style:none':
      return F(<div style={{ display: 'flex', alignItems: 'center', height: '100%' }}><Bar h={5} w={34} color={txt} /></div>);

    // ── action_bar_style ──
    case 'layout_action_bar_style:classic':
      return F(<div style={{ display: 'flex', gap: 4 }}><Bar h={8} w={18} color={LINE} r={2} /><Bar h={8} w={18} color={p} r={2} /></div>);
    case 'layout_action_bar_style:segmented':
      return F(<div style={{ display: 'flex', border: `1px solid ${LINE}`, borderRadius: 4, overflow: 'hidden' }}><div style={{ flex: 1, height: 12, background: p }} /><div style={{ flex: 1, height: 12 }} /><div style={{ flex: 1, height: 12 }} /></div>);
    case 'layout_action_bar_style:pills':
      return F(<div style={{ display: 'flex', gap: 4 }}><Box w={16} h={12} color={p} r={6} /><Box w={16} h={12} color={LINE} r={6} /><Box w={16} h={12} color={LINE} r={6} /></div>);

    // ── card_style ──
    case 'layout_card_style:classic':
      return F(<Box w="100%" h={36} color={card} r={6} style={{ border: '1px solid #f3f4f6' }} />);
    case 'layout_card_style:elevated':
      return F(<Box w="100%" h={36} color={card} r={6} style={{ boxShadow: '0 2px 4px rgba(0,0,0,0.15)' }} />);
    case 'layout_card_style:outlined':
      return F(<Box w="100%" h={36} color={card} r={6} style={{ border: `1px solid ${LINE}` }} />);
    case 'layout_card_style:flat':
      return F(<Box w="100%" h={36} color={card} r={6} />);
    case 'layout_card_style:tinted':
      return F(<Box w="100%" h={36} color={p} r={6} style={{ opacity: 0.18 }} />);

    // ── category_style ──
    case 'layout_category_style:classic':
      return F(<div style={{ display: 'flex', gap: 6 }}><Circle size={14} color={p} /><Circle size={14} color={LINE} /><Circle size={14} color={LINE} /></div>);
    case 'layout_category_style:circle_thumbs':
      return F(<div style={{ display: 'flex', gap: 6 }}><Circle size={16} color={p} /><Circle size={16} color={LINE} /><Circle size={16} color={LINE} /></div>);
    case 'layout_category_style:text_tabs':
      return F(<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Bar h={4} w={18} color={p} /><Bar h={4} w={14} color={SUB} /><Bar h={4} w={14} color={SUB} /></div>);
    case 'layout_category_style:sidebar_list':
      return F(<div style={{ flex: 1, display: 'flex', gap: 4 }}><div style={{ width: '30%', display: 'flex', flexDirection: 'column', gap: 3 }}><Bar h={3} w="100%" color={p} /><Bar h={3} w="100%" color={SUB} /><Bar h={3} w="100%" color={SUB} /></div><div style={{ flex: 1, background: card, borderRadius: 3, border: '1px solid #f3f4f6' }} /></div>);
    case 'layout_category_style:list_rows':
      return F(<div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>{[0, 1, 2].map((i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Box w={9} h={9} color={i === 0 ? p : LINE} r={2} />
          <Bar h={4} w="58%" color={i === 0 ? txt : SUB} />
          <span style={{ fontSize: 9, color: SUB, marginLeft: 'auto' }}>›</span>
        </div>
      ))}</div>);
    case 'layout_category_style:grid_cards':
      return F(<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}><Box h={16} color={card} r={3} style={{ border: '1px solid #f3f4f6' }} /><Box h={16} color={card} r={3} style={{ border: '1px solid #f3f4f6' }} /><Box h={16} color={card} r={3} style={{ border: '1px solid #f3f4f6' }} /><Box h={16} color={card} r={3} style={{ border: '1px solid #f3f4f6' }} /></div>);

    // ── item_card_style ──
    case 'layout_item_card_style:classic':
      return F(<div style={{ display: 'flex', gap: 4 }}><Box w={20} h={32} color={p} r={3} /><div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3, justifyContent: 'center' }}><Bar h={4} w="80%" color={txt} /><Bar h={3} w="50%" color={SUB} /><Bar h={4} w="30%" color={a} /></div></div>);
    case 'layout_item_card_style:image_top':
      return F(<><Box w="100%" h={20} color={p} r={3} /><div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 3 }}><Bar h={4} w="70%" color={txt} /><Bar h={3} w="40%" color={a} /></div></>);
    case 'layout_item_card_style:image_left':
      return F(<div style={{ display: 'flex', gap: 4 }}><Box w={24} h={32} color={p} r={3} /><div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3, justifyContent: 'center' }}><Bar h={4} w="80%" color={txt} /><Bar h={3} w="50%" color={SUB} /></div></div>);
    case 'layout_item_card_style:text_compact':
      return F(<div style={{ display: 'flex', flexDirection: 'column', gap: 4, justifyContent: 'center', flex: 1 }}><Bar h={4} w="70%" color={txt} /><Bar h={3} w="40%" color={a} /></div>);
    case 'layout_item_card_style:large_photo':
      return F(<div style={{ height: 32, borderRadius: 3, background: `linear-gradient(135deg, ${p}, ${a})`, display: 'flex', alignItems: 'flex-end', padding: 3 }}><Bar h={4} w={24} color="#fff" /></div>);

    // ── cart_style ──
    case 'layout_cart_style:classic':
      return F(<div style={{ display: 'flex', justifyContent: 'flex-end' }}><Box w={20} h={12} color={p} r={3} /></div>);
    case 'layout_cart_style:right_rail':
      return F(<div style={{ flex: 1, display: 'flex', gap: 4 }}><div style={{ flex: 1, background: card, borderRadius: 3, border: '1px solid #f3f4f6' }} /><Box w={20} h={36} color={p} r={3} /></div>);
    case 'layout_cart_style:floating_fab':
      return F(<div style={{ flex: 1, position: 'relative' }}><div style={{ height: 22, background: card, borderRadius: 3, border: '1px solid #f3f4f6' }} /><Circle size={16} color={p} style={{ position: 'absolute', right: 2, bottom: 2, border: '2px solid #fff' }} /></div>);
    case 'layout_cart_style:bottom_bar':
      return F(<><div style={{ height: 22, background: card, borderRadius: 3, border: '1px solid #f3f4f6' }} /><Bar h={9} w="100%" color={p} r={2} /></>);

    // ── mobile_nav_style ──
    case 'layout_mobile_nav_style:classic':
      return F(<Bar h={3} w="100%" color={LINE} />);
    case 'layout_mobile_nav_style:floating_pill':
      return F(<div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}><Box w={40} h={10} color={p} r={6} /></div>);
    case 'layout_mobile_nav_style:bottom_bar':
      return F(<Bar h={10} w="100%" color={p} r={2} />);
    case 'layout_mobile_nav_style:none':
      return F(<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}><span style={{ fontSize: 9, color: SUB }}>No nav bar</span></div>);

    default:
      return F(<Bar h={20} w="100%" color={LINE} />);
  }
}