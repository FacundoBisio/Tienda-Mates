'use client';

// src/components/Accordion.tsx
import React, { useId, useState } from 'react';

type FaqItem = { title: string; content: string };

const Accordion = ({ items }: { items: FaqItem[] }) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const uid = useId();

  const toggle = (index: number) => {
    setActiveIndex(activeIndex === index ? null : index);
  };

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const isOpen = activeIndex === index;
        const buttonId = `${uid}-q${index}`;
        const panelId = `${uid}-a${index}`;
        return (
          <div
            key={index}
            className={`rounded-2xl overflow-hidden border transition-colors duration-[var(--dur-ui)] ${
              isOpen ? 'border-[#4C674A]/40 shadow-sm' : 'border-[#E8E3DC]'
            } bg-white`}
          >
            <button
              id={buttonId}
              onClick={() => toggle(index)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className="w-full flex justify-between items-center px-6 py-5 text-left transition-colors hover:bg-[#f8f6f2]"
            >
              <span className={`text-sm font-medium leading-snug pr-4 transition-colors ${isOpen ? 'text-[#3C503A]' : 'text-[#1C1C1C]'}`}>
                {item.title}
              </span>
              <span aria-hidden="true" className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-[transform,background-color,color] duration-[var(--dur-ui)] ease-[var(--ease-out)] motion-reduce:transition-none ${isOpen ? 'bg-[#4C674A] text-white rotate-180' : 'bg-[#F0EDE8] text-[#6B6A62]'}`}>
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </span>
            </button>

            {/* Siempre en el DOM (SEO del FAQ); la altura cambia sin animar y el texto entra con opacity/transform */}
            <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!isOpen} className="accordion-panel">
              <p className="px-6 pb-5 text-sm text-[#666] leading-relaxed border-t border-[#F0EDE8] pt-4">
                {item.content}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default Accordion;
