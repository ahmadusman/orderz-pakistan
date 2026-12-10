// Deals & offers — the ONE definition of what an offer is, shared by every
// surface that shows them:
//   • the web strip (WebSpecialOffers, inside WebMenu)
//   • the classic mobile offers section (CustomerMenu)
//   • the Classic → Design 1 deals band (ClassicDesign1Deals)
//
// Two sources feed the same band:
//   1. the vendor's own Deals list (VendorDeal) — each one FEATURES a menu item
//      (product_id) with optional eyebrow/headline copy over it; and
//   2. the vendor's discounted dishes (has_discount + discount_value) — what
//      the web block has always shown, so web and mobile can never drift.
// A band is empty — and hides itself, heading included — only when BOTH are.

/** True for a menu item the vendor has put on offer. */
export function isSpecialOffer(item) {
  return !!item && item.has_discount === true && Number(item.discount_value) > 0;
}

/** The discounted dishes on offer, optionally capped. */
export function selectSpecialOffers(items, max) {
  const offers = (items || []).filter(isSpecialOffer);
  return max ? offers.slice(0, max) : offers;
}

/** "20% OFF" / "5 OFF" — the deal card's eyebrow for a discounted dish. */
export function discountLabel(item) {
  if (!isSpecialOffer(item)) return '';
  return item.discount_type === 'percentage'
    ? `${item.discount_value}% OFF`
    : `${Number(item.discount_value)} OFF`;
}

/**
 * The cards the Design 1 deals band renders, in order:
 *   { id, eyebrow, headline, image_url, item }
 * A vendor deal is built from the product it features: the photo defaults to
 * the product's own photo and the headline to its name, so a card with no copy
 * still says something. `item` is the menu item a tap opens.
 */
export function buildDealCards(offerItems, vendorDeals, menuItems, max = 8) {
  const byId = new Map((menuItems || []).map((item) => [item.id, item]));

  const authored = (vendorDeals || [])
    .filter((deal) => deal && (deal.product_id || deal.headline))
    .map((deal) => {
      const item = deal.product_id ? byId.get(deal.product_id) || null : null;
      return {
        id: `deal-${deal.id}`,
        eyebrow: deal.eyebrow || '',
        headline: deal.headline || item?.name || '',
        image_url: deal.image_url || item?.image_url || '',
        item,
      };
    })
    .filter((card) => card.headline || card.image_url);

  const dishes = (offerItems || [])
    .filter(isSpecialOffer)
    .map((item) => ({
      id: `item-${item.id}`,
      eyebrow: discountLabel(item),
      headline: item.name || '',
      image_url: item.image_url || '',
      item,
    }));

  return [...authored, ...dishes].slice(0, max);
}