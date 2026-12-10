import React from 'react';

// Classic Design 1 — category tiles: the vendor's menu categories as squares
// that jump to that category's section further down the sheet.
//
// Long names ("Rice Combinations", "Mix Vegetables") used to wrap to a different
// number of lines per tile, so labels knocked the row out of alignment. Every
// item is now a fixed 72px column with a fixed 72×72 tile, and the label is
// clamped to two lines with a reserved 2.5em height — one line or two, every
// tile occupies exactly the same box (a third line is cut off with an ellipsis).
// The rules are scoped under .c1-cats so no other surface can be affected.

const CAT_STYLES = `
.c1-cats .cat{ width:72px; display:flex; flex-direction:column; align-items:center; flex:0 0 auto; background:none; border:none; padding:0; cursor:pointer; }
.c1-cats .cat .tile{ width:72px; height:72px; border-radius:16px; overflow:hidden; display:flex; align-items:center; justify-content:center; background-color:var(--c1-chip); }
.c1-cats .clbl{
  margin-top:6px;
  width:100%;
  font-size:11.5px;
  line-height:1.25;
  text-align:center;
  font-weight:600;
  color:var(--c1-ink);
  display:-webkit-box;
  -webkit-line-clamp:2;
  -webkit-box-orient:vertical;
  overflow:hidden;
  min-height:2.5em;
}
`;

export default function ClassicDesign1CategoryTiles({ categories = [], onSelect }) {
  if (!categories.length) return null;
  return (
    <div
      className="c1-noscroll c1-cats flex gap-3"
      style={{ overflowX: 'auto', padding: '2px 16px 4px', scrollbarWidth: 'none', alignItems: 'flex-start' }}
    >
      <style>{CAT_STYLES}</style>
      {categories.map((cat) => {
        const label = cat.name || 'Menu';
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelect(cat.id)}
            className="cat"
            title={label}
          >
            <div className="tile">
              {cat.image_url ? (
                <img
                  src={cat.image_url}
                  alt={label}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--brand)' }}>
                  {label.trim().charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <p className="clbl">{label}</p>
          </button>
        );
      })}
    </div>
  );
}