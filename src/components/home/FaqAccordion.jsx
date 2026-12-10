import React from 'react';

// Editorial FAQ: native <details> accordion. The +/− marker, hover colour and
// borders live in editorial.css (.faq). First item opens by default.
export default function FaqAccordion({ items = [] }) {
  return (
    <div className="faq">
      {items.map((faq, i) => (
        <details key={i} open={i === 0}>
          <summary>{faq.question}</summary>
          <p>{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}