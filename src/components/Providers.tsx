'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { CartProvider } from '@/context/Cart';
import { ToastContainer } from 'react-toastify';
import Header from './Header';
import AnnouncementBar from './AnnouncementBar';
import Footer from './Footer';

// Lazy-load heavy components not needed for the initial paint
const CartSidebar    = dynamic(() => import('./CartSidebar'),   { ssr: false });
const WhatsAppButton = dynamic(() => import('./WhatsAppButton'), { ssr: false });

export default function Providers({ children }: { children: React.ReactNode }) {
  const [isCartOpen, setCartOpen] = useState(false);

  return (
    <CartProvider>
      {/* nombre propio: el header queda quieto durante las view transitions */}
      <div className="site-top fixed top-0 left-0 right-0 z-50 [view-transition-name:site-header]">
        {/* Franja del notch/Dynamic Island (viewport-fit=cover; en el navegador mide 0) */}
        <div aria-hidden="true" className="h-[env(safe-area-inset-top,0px)] bg-[#3C503A]" />
        <AnnouncementBar />
        <Header onCartOpen={() => setCartOpen(true)} />
      </div>

      <div className="bg-[#FAFAF8] text-[#1C1C1C] relative pt-[env(safe-area-inset-top,0px)]">
        {children}
      </div>

      <CartSidebar isOpen={isCartOpen} onClose={() => setCartOpen(false)} />
      <WhatsAppButton hidden={isCartOpen} />
      <Footer />
      <ToastContainer
        position="top-right"
        autoClose={2500}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss={false}
        style={{ zIndex: 99999 }}
      />
    </CartProvider>
  );
}