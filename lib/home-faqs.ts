import { CONTACT } from '@/lib/contact';

/**
 * Home page FAQs. The visible list (components/FAQ.tsx) and the copy search
 * engines read (app/page.tsx) both come from here, so they always match.
 *
 * Keep these in line with the Refund & Cancellation Policy and the Terms in
 * components/LegalPolicyPage.tsx. Trip prices are left out on purpose: they
 * change, and each trip page shows the current one.
 */
export type HomeFaq = {
  id: string;
  question: string;
  answer: string;
  link?: { href: string; label: string };
};

export const HOME_FAQS: HomeFaq[] = [
  {
    id: 'book',
    question: 'How do I book?',
    answer:
      'Pick a trip and a date, sign in, add the traveller details and pay. You can pay in full or, where it is offered, lock your seat with a smaller amount and pay the rest later. Your booking is confirmed once we have received and verified the payment, and we send the confirmation by email.',
    link: { href: '/trips', label: 'See upcoming trips' },
  },
  {
    id: 'cost',
    question: 'How much do trips cost?',
    answer:
      'Every trip page shows the current price per person. It depends on the destination, the number of days and the room sharing you choose. Taxes and fees are included at checkout, optional add-ons cost extra, and you see the full total before you pay.',
  },
  {
    id: 'included',
    question: "What's included and what's not?",
    answer:
      'Most trips include transport from the pickup point, shared stays, sightseeing transfers, and breakfast and dinner on the days listed. Lunch, entry tickets, adventure activities, travel insurance and personal expenses are usually not included. Each trip page has the exact list, so check it before you book.',
  },
  {
    id: 'pickup',
    question: 'Where do trips start from?',
    answer:
      'Most trips start and end in Delhi. Some also pick up from other cities, such as Chandigarh or Jaipur. The pickup points are listed on each trip page.',
  },
  {
    id: 'seat-lock',
    question: 'What is seat lock?',
    answer:
      'Seat lock lets you hold your seat by paying a fixed amount per person now, shown on the trip page, and the rest later. The balance is due a few days before departure. You see the exact date before you pay, and on your booking. The seat-lock amount is non-refundable once your seat is confirmed. If the balance is not paid on time, the seat may be released.',
  },
  {
    id: 'cancel',
    question: 'What if I need to cancel?',
    answer:
      `Email ${CONTACT.supportEmail} or message us on WhatsApp with your booking ID. The cancellation charge is 25% if you cancel 30 days or more before departure, 50% for 15 to 29 days, 75% for 7 to 14 days, and 100% for less than 7 days. Seat-lock amounts, payment gateway fees and costs we cannot recover from suppliers are also not refunded. Approved refunds are started within 5 to 7 working days.`,
    link: { href: '/refund-policy', label: 'Read the Refund & Cancellation Policy' },
  },
  {
    id: 'we-cancel',
    question: 'What if Ghumakkars cancels a trip?',
    answer:
      'If we cancel before departure for our own reasons, such as too few travellers, you get a 100% refund of what you paid us. You can move to another departure or keep it as trip credit instead if you prefer. If weather, a landslide, a road closure or a government restriction stops the trip, we first offer a safe alternative, a new date or trip credit. Any refund in that case is limited to what we can recover from hotels, transporters and other suppliers.',
    link: { href: '/refund-policy', label: 'Read the Refund & Cancellation Policy' },
  },
  {
    id: 'solo',
    question: 'Can I come alone?',
    answer:
      'Yes. About half of our bookings are for just one person, so you are unlikely to be the only one. You travel, stay and explore with the group, and rooms are shared as described on the trip page.',
  },
  {
    id: 'who',
    question: 'Who can join a trip?',
    answer:
      'Everyone is welcome: solo travellers, couples, friends and families. You must be at least 18 to make a booking. Anyone under 18 needs to travel with a parent or guardian, or have consent and documents we accept for that trip. All travellers must carry a valid ID.',
  },
  {
    id: 'safety',
    question: 'Is it safe?',
    answer:
      'We plan for safety, but no trip is free of risk, especially on mountain roads, on treks and in bad weather. Most trips travel with a trip captain, and each trip page lists the support that is included. If the weather or a road becomes unsafe, we may change the plan. Tell us about any medical condition before you book, and consider travel insurance, as it is not included.',
  },
  {
    id: 'referral',
    question: 'How does the referral program work?',
    answer:
      "Share your referral code with a friend. When they sign up with it and their first booking is confirmed, you get ₹100 and they get ₹50 in wallet credit. You can both use it on your next booking.",
    link: { href: '/referral', label: 'Get your referral code' },
  },
];
