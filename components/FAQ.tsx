'use client';

import type React from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, HelpCircle, User, Mail, MessageSquare, Send } from 'lucide-react';
import ScrollAnimation from './ScrollAnimation';
import SnowCap from '@/components/winter/SnowCap'; // WINTER: remove after the season
import AfterHydration from './AfterHydration';
import { CONTACT } from '@/lib/contact';
import { HOME_FAQS } from '@/lib/home-faqs';

export default function FAQ() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [message, setMessage] = useState('');

  const toggleFAQ = (id: string) => {
    setOpenId(openId === id ? null : id);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const contactReason = reason === 'custom' ? customReason : reason;
    const whatsappMessage = `Hello! I'd like to get in touch.\n\n*Name:* ${name}\n*Email:* ${email}\n*Reason:* ${contactReason}\n*Message:* ${message}`;
    const encodedMessage = encodeURIComponent(whatsappMessage);
    const whatsappUrl = `${CONTACT.whatsappLink}?text=${encodedMessage}`;
    
    window.open(whatsappUrl, '_blank');
  };

  return (
    <section id="faq" className="scroll-mt-20 py-16 md:py-24 lg:py-32 bg-white border-t border-purple-100 relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute inset-0 opacity-5 pointer-events-none">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-purple-200 rounded-full blur-3xl"></div>
        <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-purple-300 rounded-full blur-3xl"></div>
      </div>
      
      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollAnimation className="text-center mb-12 md:mb-16 lg:mb-20 px-4">
          <div className="inline-flex items-center justify-center mb-4 md:mb-6">
            <HelpCircle className="h-8 w-8 md:h-10 md:w-10 text-purple-600 mr-3" />
            <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-light text-gray-900 tracking-tight">
              Got questions?
            </h2>
          </div>
          <p className="text-base sm:text-lg md:text-xl text-gray-600 max-w-3xl mx-auto font-light leading-relaxed">
            Here&apos;s what people usually ask before their first trip with us.
          </p>
        </ScrollAnimation>

        <div className="space-y-4 md:space-y-5">
          {HOME_FAQS.map((faq, index) => (
            <ScrollAnimation key={faq.id} delay={index * 50}>
              <SnowCap bare />{/* WINTER: remove after the season */}
              <div className="bg-white border-2 border-purple-100 rounded-xl md:rounded-2xl overflow-hidden transition-all duration-300 hover:border-purple-200 hover:shadow-lg">
              <button
                onClick={() => toggleFAQ(faq.id)}
                className="w-full px-5 md:px-6 lg:px-8 py-4 md:py-5 flex items-center justify-between text-left group"
                aria-expanded={openId === faq.id}
                aria-controls={`faq-${faq.id}`}
              >
                <h3 className="text-base md:text-lg lg:text-xl font-semibold text-gray-900 pr-4 tracking-tight group-hover:text-purple-600 transition-colors">
                  {faq.question}
                </h3>
                <ChevronDown
                  className={`h-5 w-5 md:h-6 md:w-6 text-purple-600 flex-shrink-0 transition-transform duration-300 ${
                    openId === faq.id ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <div
                id={`faq-${faq.id}`}
                className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  openId === faq.id ? 'max-h-[40rem] opacity-100' : 'invisible max-h-0 opacity-0'
                }`}
              >
                <div className="px-5 md:px-6 lg:px-8 pb-4 md:pb-5 lg:pb-6">
                  <div className="pt-2 border-t border-purple-100">
                    <p className="text-sm md:text-base text-gray-600 font-light leading-relaxed pt-4">
                      {faq.answer}
                    </p>
                    {faq.link && (
                      <Link
                        href={faq.link.href}
                        className="mt-3 inline-block text-sm md:text-base font-semibold text-purple-700 underline underline-offset-2 hover:text-purple-900"
                      >
                        {faq.link.label}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              </div>
            </ScrollAnimation>
          ))}
        </div>

        <ScrollAnimation className="mt-12 md:mt-16 lg:mt-20">
          <SnowCap bare />{/* WINTER: remove after the season */}
          <div className="bg-gradient-to-br from-purple-50/50 to-white border-2 border-purple-100 rounded-xl md:rounded-2xl p-6 md:p-8 lg:p-10 shadow-lg">
            <div className="text-center mb-6 md:mb-8">
              <h3 className="text-xl md:text-2xl lg:text-3xl font-light text-gray-900 mb-2 tracking-tight">
                Still have questions?
              </h3>
              <p className="text-sm md:text-base text-gray-600 font-light">
                Get in touch with us and we&apos;ll get back to you soon
              </p>
            </div>

            <AfterHydration className="h-[502px] md:h-[590px]">
            <form onSubmit={handleSubmit} className="space-y-5 md:space-y-6">
              <div>
                <label htmlFor="contact-name" className="block text-xs md:text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">
                  Your Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 md:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-purple-400" />
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full pl-10 md:pl-12 pr-4 py-3 md:py-3.5 border-2 border-purple-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 focus:outline-none text-sm md:text-base text-gray-900 placeholder-gray-500 bg-white rounded-lg transition-all"
                    placeholder="Enter your full name"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-email" className="block text-xs md:text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">
                  Your Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 md:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-purple-400" />
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-10 md:pl-12 pr-4 py-3 md:py-3.5 border-2 border-purple-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 focus:outline-none text-sm md:text-base text-gray-900 placeholder-gray-500 bg-white rounded-lg transition-all"
                    placeholder="your.email@example.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-reason" className="block text-xs md:text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">
                  Reason for Contacting
                </label>
                <div className="relative">
                  <HelpCircle className="absolute left-3 md:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-purple-400 pointer-events-none z-10" />
                  <select
                    id="contact-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                    className="w-full pl-10 md:pl-12 pr-4 py-3 md:py-3.5 border-2 border-purple-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 focus:outline-none text-sm md:text-base rounded-lg transition-all appearance-none bg-white cursor-pointer text-gray-900"
                  >
                    <option value="" className="text-gray-500">Select a reason</option>
                    <option value="General Inquiry" className="text-gray-900">General Inquiry</option>
                    <option value="Booking Question" className="text-gray-900">Booking Question</option>
                    <option value="Trip Information" className="text-gray-900">Trip Information</option>
                    <option value="Payment Issue" className="text-gray-900">Payment Issue</option>
                    <option value="Cancellation Request" className="text-gray-900">Cancellation Request</option>
                    <option value="Partnership" className="text-gray-900">Partnership</option>
                    <option value="Feedback" className="text-gray-900">Feedback</option>
                    <option value="custom" className="text-gray-900">Other (Custom)</option>
                  </select>
                  <ChevronDown className="absolute right-3 md:right-4 top-1/2 transform -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-purple-400 pointer-events-none" />
                </div>
              </div>

              {reason === 'custom' && (
                <div>
                  <label htmlFor="custom-reason" className="block text-xs md:text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">
                    Please Specify
                  </label>
                  <div className="relative">
                    <HelpCircle className="absolute left-3 md:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-purple-400" />
                    <input
                      id="custom-reason"
                      type="text"
                      value={customReason}
                      onChange={(e) => setCustomReason(e.target.value)}
                      required={reason === 'custom'}
                      className="w-full pl-10 md:pl-12 pr-4 py-3 md:py-3.5 border-2 border-purple-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 focus:outline-none text-sm md:text-base text-gray-900 placeholder-gray-500 bg-white rounded-lg transition-all"
                      placeholder="Please specify your reason"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="contact-message" className="block text-xs md:text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">
                  Your Message
                </label>
                <div className="relative">
                  <MessageSquare className="absolute left-3 md:left-4 top-4 h-4 w-4 md:h-5 md:w-5 text-purple-400" />
                  <textarea
                    id="contact-message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                    rows={5}
                    className="w-full pl-10 md:pl-12 pr-4 py-3 md:py-3.5 border-2 border-purple-200 focus:border-purple-400 focus:ring-2 focus:ring-purple-100 focus:outline-none text-sm md:text-base text-gray-900 placeholder-gray-500 bg-white rounded-lg transition-all resize-none"
                    placeholder="Tell us more about your inquiry..."
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-purple-600 text-white py-3.5 md:py-4 text-sm md:text-base font-semibold tracking-wide uppercase hover:bg-purple-700 transition-all duration-200 flex items-center justify-center space-x-2 rounded-lg shadow-lg hover:shadow-xl"
              >
                <span>Send via WhatsApp</span>
                <Send className="h-4 w-4 md:h-5 md:w-5" />
              </button>
            </form>
            </AfterHydration>
          </div>
        </ScrollAnimation>
      </div>
    </section>
  );
}
