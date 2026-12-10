import React from 'react';

// Vendor logos shown on the home page — actual OrderFlow restaurants.
const VENDORS = [
  { name: 'Grace Pizza', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/46cbe3fd0_540001746_1173918138088751_3801664710295549091_n.jpg' },
  { name: 'Bonfire Pizza Kitchen', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/c3a7280be_bonfirepizzakitchen.jpg' },
  { name: "Cafe d'bono", url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/55cf4ef41_cafedbono.png' },
  { name: 'Cafe & Co.', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/284504572_cafenco.jpg' },
  { name: 'Chilli Chills', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/49b401885_chilichills.jpg' },
  { name: 'Food Station', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/1406c598c_foodstation.jpg' },
  { name: 'Hello Pizza', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/e372a49e5_hellopizza.jpg' },
  { name: 'Hungry Tummy', url: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/b13ccbea7_hungrytummy.jpg' },
];

export default function VendorLogos() {
  return (
    <section className="vlogos" aria-label="Restaurants on OrderFlow">
      <h3>Powering restaurants like</h3>
      <div className="row">
        {VENDORS.map((v) => (
          <div className="tile" key={v.name} title={v.name}>
            <img src={v.url} alt={v.name} loading="lazy" />
          </div>
        ))}
      </div>
    </section>
  );
}