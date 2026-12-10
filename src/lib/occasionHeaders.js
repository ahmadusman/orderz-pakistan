// Fixed, reviewed AI-header prompts for seasonal / occasion design templates.
//
// Religious imagery carries real sensitivities, so nothing here is improvised
// by the model at request time: each occasion ships its own frozen prompt
// (imagePrompt, and videoPrompt — or videoVariants where the vendor picks
// between concepts). The generated asset lands in the existing Drill-In
// home-card fields (drillin_hero_image / drillin_hero_video), so it flows
// through the normal design settings, publish flow, and customer surfaces
// with no new media keys.
//
// Hard exclusions baked into every Islamic-occasion prompt: no people, faces,
// figures or religious figures; no text, letters, Arabic or Quranic
// calligraphy of any kind — the greeting is rendered by the website as REAL
// TYPE over the header (drillin_hero_headline, with a per-occasion default),
// so it is sharp, correct, editable and localisable; no identifiable real
// mosque — generic minaret silhouettes only.
//
// Video IS offered for the Islamic occasions, behind a MANDATORY vendor
// review gate in OccasionHeaderOffer: the video provider has no hard
// negative-constraint API (exclusions are prompt-level only), so the vendor
// must play the full clip — with the exclusions listed beside it — before
// Apply unlocks, and a Reject button discards the clip and offers upload.
// 10 Muharram offers NO generation at all: it is a day of mourning, not a
// festival — vendors upload their own respectful photo; no AI video ever.

// Exclusion checklist shown beside the review player. Islamic occasions use
// the full list; Eid ul Adha's cartoon-animal concept needs the human-faces
// clarification, so it carries its own override.
export const ISLAMIC_VIDEO_EXCLUSIONS = [
  'No people or faces',
  'No religious figures',
  'No text or script of any kind',
  'No identifiable real mosque — generic minaret silhouettes only',
];

export const DEFAULT_VIDEO_EXCLUSIONS = [
  'No people or faces',
  'No text or letters of any kind',
];

export const OCCASIONS = [
  {
    id: 'ramadan',
    label: 'Ramadan Kareem',
    allowVideo: true,
    defaultHeadline: 'Ramadan Mubarak',
    videoExclusions: ISLAMIC_VIDEO_EXCLUSIONS,
    matchKeywords: ['ramadan kareem', 'ramadan'],
    imagePrompt: 'A serene Ramadan night still-life for a restaurant header: ornate glowing brass fanoos lanterns, a crescent moon high in a deep indigo starry sky, a small brass dish of dates, warm amber lamplight and soft bokeh, elegant and inviting. Strictly no people, no faces, no figures, no hands, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoPrompt: 'A serene Ramadan night scene: a glowing crescent moon slowly rising behind the silhouette of a generic mosque minaret, stars gently appearing one by one and twinkling in a deep indigo night sky, calm and peaceful. Slow gentle motion, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no hands, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only a generic minaret silhouette.',
  },
  {
    id: 'eid_fitr',
    label: 'Eid ul Fitr',
    allowVideo: true,
    defaultHeadline: 'Eid Mubarak',
    videoExclusions: ISLAMIC_VIDEO_EXCLUSIONS,
    matchKeywords: ['eid ul fitr', 'eid al fitr', 'eid fitr', 'meethi eid'],
    imagePrompt: 'A festive Eid al-Fitr celebration still-life for a restaurant header: glowing decorative lanterns, a golden crescent moon, platters of traditional sweets such as baklava, maamoul and dates, warm celebratory gold and cream tones. Strictly no people, no faces, no figures, no hands, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoPrompt: 'A warm festive Eid night scene: a glowing crescent moon rising behind the silhouette of a generic mosque minaret, brighter stars twinkling in a deep blue night sky, subtle celebratory golden light drifting gently, joyful yet calm. Slow gentle motion, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no hands, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only a generic minaret silhouette.',
  },
  {
    id: 'eid_adha',
    label: 'Eid ul Adha',
    allowVideo: true,
    defaultHeadline: 'Bari Eid Mubarak',
    // Eid ul Adha commemorates sacrifice: cartoon animals read as lighthearted
    // to some vendors and flippant to others. BOTH concepts are offered and the
    // vendor picks — neither is the only option. Geometric patterns is the
    // preselected default (dignified); festive animals is the opt-in.
    videoExclusions: [
      'No people or human faces',
      'No religious figures',
      'No text or script of any kind',
      'No identifiable real mosque — generic minaret silhouettes only',
    ],
    matchKeywords: ['eid ul adha', 'eid al adha', 'eid adha', 'eid ul azha', 'bakra eid', 'bakrid'],
    imagePrompt: 'An elegant Islamic geometric composition in deep green and gold for a restaurant header: intricate repeating star-and-polygon patterns with subtle gold filigree and soft luxurious lighting. Strictly no people, no faces, no figures, no animals, no text or letters of any kind, no Arabic or Quranic calligraphy. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoVariants: [
      {
        id: 'geometric_patterns',
        label: 'Geometric patterns (dignified)',
        prompt: 'An elegant Islamic geometric pattern animation: intricate repeating star-and-polygon motifs in deep green and gold slowly drifting and glowing, subtle gold filigree shimmer, warm luxurious lighting, dignified and festive. Slow gentle motion, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no animals, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy.',
      },
      {
        id: 'festive_animals',
        label: 'Festive animals (cartoon 3D)',
        prompt: 'Stylised friendly 3D cartoon animals in a warm festive Eid setting: a cheerful cartoon goat and a gentle cartoon cow decorated with subtle festive garlands, surrounded by soft string lights and gentle bokeh, cute rounded friendly render style, clearly not photoreal. Slow gentle motion, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people and no human faces or hands, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture.',
      },
    ],
  },
  {
    id: 'eid_milad',
    label: 'Eid Milad un Nabi',
    allowVideo: true,
    videoExclusions: ISLAMIC_VIDEO_EXCLUSIONS,
    matchKeywords: ['eid milad', 'milad un nabi', 'milad'],
    imagePrompt: 'A respectful decorative composition in soft green and white for a restaurant header: delicate Islamic geometric patterns, glowing lanterns, gentle diffused light, calm and dignified. Strictly no people, no faces, no figures, no religious figures of any kind, no text or letters, no Arabic or Quranic calligraphy, no identifiable real mosque. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoPrompt: 'A calm, dignified decorative scene in soft green and white: delicate Islamic geometric patterns slowly shifting, glowing lanterns casting gentle warm light, peaceful and reverent. Slow gentle motion, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no religious figures of any kind, no text or letters, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture.',
  },
  {
    id: 'muharram',
    label: '10 Muharram (Ashura)',
    allowVideo: false,
    noGeneration: true,
    matchKeywords: ['muharram', 'ashura'],
    note: '10 Muharram (Ashura) is a day of mourning, not a festival. To avoid generating anything inappropriate — celebratory imagery above all — OrderFlow does not offer AI photos or videos for this occasion. You can upload your own respectful photo anytime in the Drill-In Home Card settings.',
  },
  {
    id: 'shab_e_miraj',
    label: 'Shab e Miraj',
    allowVideo: true,
    videoExclusions: ISLAMIC_VIDEO_EXCLUSIONS,
    matchKeywords: ['shab e miraj', 'shab miraj', 'miraj', 'isra'],
    imagePrompt: 'A reverent night scene for a restaurant header: a deep midnight-blue sky full of stars, the soft silhouette of a generic domed skyline with minarets against the moonlight, calm and contemplative. Strictly no people, no faces, no figures, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoPrompt: 'A reverent night scene: a deep midnight-blue sky full of slowly twinkling stars, the soft silhouette of a generic domed skyline with minarets against the moonlight, calm and contemplative. Slow gentle upward camera drift, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture.',
  },
  {
    id: 'shab_e_barat',
    label: 'Shab e Barat',
    allowVideo: true,
    videoExclusions: ISLAMIC_VIDEO_EXCLUSIONS,
    matchKeywords: ['shab e barat', 'shab barat', 'barat'],
    imagePrompt: 'A tranquil night scene for a restaurant header: a soft navy sky, glowing lanterns casting gentle warm light, subtle decorative patterns, peaceful and calm. Strictly no people, no faces, no figures, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoPrompt: 'A tranquil night scene: a soft navy sky, glowing lanterns casting gentle warm light, subtle decorative patterns drifting slowly, peaceful and calm. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture.',
  },
  {
    id: 'lailatul_qadr',
    label: 'Lailatul Qadr',
    allowVideo: true,
    videoExclusions: ISLAMIC_VIDEO_EXCLUSIONS,
    matchKeywords: ['lailatul qadr', 'laylatul qadr', 'lailat ul qadr', 'laylat al qadr', 'shab e qadr', 'qadr'],
    imagePrompt: 'A restrained, reverent night scene for a restaurant header: a quiet deep-blue night sky with subtle starlight and a faint soft glow near the horizon, minimal and contemplative. Strictly no people, no faces, no figures, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture. No words anywhere in the image; the occasion name is rendered separately by the website as real text. Wide cinematic composition.',
    videoPrompt: 'A restrained, reverent night scene: a quiet deep-blue night sky with subtle starlight slowly twinkling and a faint soft glow near the horizon, minimal and contemplative. Slow gentle motion, calm seamless motion for a background loop. Vertical portrait composition. Strictly no people, no faces, no figures, no religious figures, no text or letters of any kind, no Arabic or Quranic calligraphy, no identifiable real mosque — only generic decorative architecture.',
  },
  // ── Secular seasonal occasions — video offered alongside photo ────────────
  // (These also pass through the mandatory video review gate.)
  {
    id: 'canada_day',
    label: 'Canada Day',
    allowVideo: true,
    matchKeywords: ['canada day'],
    imagePrompt: 'A festive Canada Day setting for a restaurant header: red-and-white maple leaf bunting and confetti, warm summer light, a welcoming café table, joyful and bright. No text, no letters, no logos, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A festive Canada Day scene: red-and-white maple leaf bunting and confetti drifting gently in warm summer light around a welcoming café table, joyful and bright. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no logos, no people, no faces.',
  },
  {
    id: 'christmas',
    label: 'Christmas',
    allowVideo: true,
    matchKeywords: ['christmas', 'xmas'],
    imagePrompt: 'A warm festive Christmas setting for a restaurant header: glowing string lights, pine branches with red ribbons and ornaments, a cosy set restaurant table, red and green tones. No text, no letters, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A warm festive Christmas scene: glowing string lights twinkling, pine branches with red ribbons and ornaments beside a cosy set restaurant table, red and green tones. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.',
  },
  {
    id: 'halloween',
    label: 'Halloween',
    allowVideo: true,
    matchKeywords: ['halloween'],
    imagePrompt: 'A moody Halloween still-life for a restaurant header: warmly glowing carved pumpkins, autumn leaves, deep purple and orange tones, playful and atmospheric. No text, no letters, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A moody Halloween scene: warmly glowing carved pumpkins flickering, autumn leaves drifting, deep purple and orange tones, playful and atmospheric. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.',
  },
  {
    id: 'valentines',
    label: "Valentine's Day",
    allowVideo: true,
    matchKeywords: ['valentine'],
    imagePrompt: "A romantic Valentine's setting for a restaurant header: red and pink roses, soft candlelight, subtle heart-shaped accents, a beautifully set restaurant table. No text, no letters, no people, no faces. Wide cinematic composition.",
    videoPrompt: "A romantic Valentine's scene: red and pink roses, candles flickering with soft warm light, subtle heart-shaped accents beside a beautifully set restaurant table. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.",
  },
  {
    id: 'pakistan_day',
    label: 'Pakistan Day',
    allowVideo: true,
    matchKeywords: ['pakistan day', 'pakistan resolution', '23 march'],
    imagePrompt: 'A festive Pakistan Day composition for a restaurant header: elegant green-and-white crescent and star motifs, decorative bunting, warm celebratory lighting. No text, no letters, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A festive Pakistan Day scene: elegant green-and-white crescent and star motifs, decorative bunting swaying gently, warm celebratory lighting. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.',
  },
  {
    id: 'defence_day',
    label: 'Defence Day',
    allowVideo: true,
    matchKeywords: ['defence day', 'defense day', '6 september'],
    imagePrompt: 'A dignified Pakistan Defence Day composition for a restaurant header: green and gold crescent and star motifs, subtle ceremonial lighting, respectful and warm. No text, no letters, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A dignified Pakistan Defence Day scene: green and gold crescent and star motifs with subtle ceremonial lighting, respectful and warm. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.',
  },
  {
    id: 'independence_day',
    label: 'Independence Day',
    allowVideo: true,
    matchKeywords: ['independence day', '14 august'],
    imagePrompt: 'A celebratory Pakistan Independence Day scene for a restaurant header: green-and-white crescent and star motifs, festive lights and soft confetti, joyful evening atmosphere. No text, no letters, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A celebratory Pakistan Independence Day scene: green-and-white crescent and star motifs, festive lights sparkling and soft confetti drifting, joyful evening atmosphere. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.',
  },
  {
    id: 'new_year',
    label: 'New Year',
    allowVideo: true,
    matchKeywords: ['new year'],
    imagePrompt: 'A New Year celebration for a restaurant header: golden fireworks over a night sky, soft sparkling bokeh, warm celebratory tones. No text, no letters, no people, no faces. Wide cinematic composition.',
    videoPrompt: 'A New Year celebration: golden fireworks blooming over a calm night sky with soft sparkling bokeh, warm celebratory tones. Slow gentle camera drift, calm seamless motion for a background loop. Vertical portrait composition. No text, no letters, no people, no faces.',
  },
];

// Match an applied design template's name to its occasion. Returns the catalog
// entry or null. Names are normalized (lowercase, non-alphanumerics collapsed)
// and matched against each entry's keywords in catalog order.
export function matchOccasionFromTemplateName(name) {
  const n = (name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!n) return null;
  for (const occ of OCCASIONS) {
    if ((occ.matchKeywords || []).some((k) => n.includes(k))) return occ;
  }
  return null;
}