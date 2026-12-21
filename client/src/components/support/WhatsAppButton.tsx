import { MessageCircle } from 'lucide-react';
import { SITE } from '../../config/site';

/**
 * Floating WhatsApp support button (bottom-right on storefront pages).
 * Opens a chat with the support number from site config, with a
 * pre-filled greeting so customers can ask for help straight away.
 */
export function WhatsAppButton() {
  const href = `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(
    `Hello ${SITE.name} support, I need help.`,
  )}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Chat with ${SITE.name} support on WhatsApp`}
      title="Chat with us on WhatsApp"
      className="group fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-full bg-[#25D366] py-3 pr-4 pl-3.5 text-white shadow-[0_10px_30px_rgba(18,140,126,0.45)] transition hover:bg-[#1eb857] hover:shadow-[0_12px_34px_rgba(18,140,126,0.55)] sm:right-6 sm:bottom-6"
    >
      <span className="relative flex">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/40" aria-hidden="true" />
        <MessageCircle size={24} className="relative" />
      </span>
      <span className="hidden text-sm font-bold sm:inline">Chat on WhatsApp</span>
    </a>
  );
}
