# Mobile UI rules

- Mobile layouts apply below 768px. Desktop layout must remain unchanged.
- Type scale: page title 20px, section title 16px, body 14px, small labels 12px, key numbers 22–24px. No text below 12px.
- Money: omit paise; below ₹1,00,000 show whole rupees with Indian commas, and from ₹1,00,000 use one-decimal compact notation (₹7.9L, ₹1.2Cr). Show each amount once, without a duplicate exact-value line.
- Use 16px side margins, 12px gaps between cards, rounded-xl cards, subtle borders, and no heavy shadows.
- Every tap target must be at least 44px tall.
- Put filters in a bottom sheet behind a filter icon; never show them inline on mobile.
- Clamp long text to 2 lines with a “more” control. Show 5 list items with a “See all” link.
- Respect Android status-bar and bottom-navigation-bar safe areas.
- Prevent horizontal page scrolling.
