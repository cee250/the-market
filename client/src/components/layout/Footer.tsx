import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  Facebook,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Twitter,
  Youtube,
} from 'lucide-react';
import { SITE } from '../../config/site';
import { api } from '../../services/api';

const whatsappUrl = `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(
  `Hello ${SITE.name} support, I need help.`,
)}`;

const features = [
  { icon: Truck, title: 'Fast delivery', text: 'Delivery anywhere in Rwanda' },
  { icon: ShieldCheck, title: 'Secure payments', text: 'MTN MoMo, Airtel Money & cards' },
  { icon: MessageCircle, title: 'WhatsApp support', text: `Chat with us on ${SITE.supportPhone}` },
  { icon: Store, title: 'Local vendors', text: 'Products from trusted sellers' },
];

const quickLinks = [
  { label: 'Home', to: '/' },
  { label: 'Shop all products', to: '/shop' },
  { label: 'My cart', to: '/cart' },
  { label: 'My orders', to: '/orders' },
  { label: 'Wishlist', to: '/wishlist' },
  { label: 'Compare', to: '/compare' },
];

const customerCare = [
  { label: 'WhatsApp support', href: whatsappUrl, external: true },
  { label: 'Email us', href: `mailto:${SITE.supportEmail}`, external: false },
  { label: 'Create account', to: '/register' },
  { label: 'Sign in', to: '/login' },
  { label: 'Reset password', to: '/password-reset' },
  { label: `Sell on ${SITE.name}`, to: '/register/vendor' },
] as const;

const socials = [
  { icon: Facebook, label: 'Facebook' },
  { icon: Instagram, label: 'Instagram' },
  { icon: Twitter, label: 'Twitter / X' },
  { icon: Youtube, label: 'YouTube' },
  { icon: Linkedin, label: 'LinkedIn' },
];

const paymentMethods = ['VISA', 'Mastercard', 'MTN MoMo', 'Airtel Money'];

type FooterLink =
  | { label: string; to: string; href?: undefined; external?: undefined }
  | { label: string; href: string; external: boolean; to?: undefined };

function FooterLinkItem({ link }: { link: FooterLink }) {
  const className = 'text-sm text-slate-400 transition hover:text-emerald-400';
  if (link.to) {
    return (
      <li>
        <Link to={link.to} className={className}>
          {link.label}
        </Link>
      </li>
    );
  }
  return (
    <li>
      <a
        href={link.href}
        {...(link.external ? { target: '_blank', rel: 'noreferrer' } : {})}
        className={className}
      >
        {link.label}
      </a>
    </li>
  );
}

/**
 * Storefront footer: service highlights strip, brand + socials, quick
 * links, customer care (WhatsApp/email/account), live category links,
 * contact details, and a bottom bar with copyright and payment badges.
 */
export function Footer() {
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .getCategories()
      .then((items) => {
        if (!cancelled) setCategories(items.slice(0, 6));
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <footer className="bg-slate-950 text-slate-300">
      {/* Service highlights */}
      <div className="border-b border-white/10">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <Icon size={20} />
              </span>
              <div>
                <p className="text-sm font-bold text-white">{title}</p>
                <p className="mt-0.5 text-xs text-slate-400">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main footer columns */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Link to="/" className="flex items-center gap-2" aria-label={`${SITE.name} home`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white">
              <ShoppingBag size={21} />
            </span>
            <span className="text-2xl font-extrabold tracking-tight text-white">{SITE.name}</span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-400">
            {SITE.name} brings together products from local vendors across Rwanda — shop fashion,
            electronics, home essentials and more, pay with mobile money or card, and get your
            order delivered to your door.
          </p>
          <div className="mt-5 flex gap-2.5">
            {socials.map(({ icon: Icon, label }) => (
              <a
                key={label}
                href="#"
                aria-label={label}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-slate-300 transition hover:bg-emerald-500 hover:text-white"
              >
                <Icon size={16} />
              </a>
            ))}
          </div>
        </div>

        <nav className="lg:col-span-2" aria-label="Quick links">
          <h3 className="text-sm font-bold tracking-wide text-white uppercase">Quick links</h3>
          <ul className="mt-4 space-y-2.5">
            {quickLinks.map((link) => (
              <FooterLinkItem key={link.label} link={link} />
            ))}
          </ul>
        </nav>

        <nav className="lg:col-span-2" aria-label="Customer care">
          <h3 className="text-sm font-bold tracking-wide text-white uppercase">Customer care</h3>
          <ul className="mt-4 space-y-2.5">
            {customerCare.map((link) => (
              <FooterLinkItem key={link.label} link={link} />
            ))}
          </ul>
        </nav>

        <nav className="lg:col-span-2" aria-label="Shop by category">
          <h3 className="text-sm font-bold tracking-wide text-white uppercase">Shop by category</h3>
          <ul className="mt-4 space-y-2.5">
            {categories.length > 0 ? (
              categories.map((category) => (
                <li key={category.slug}>
                  <Link to={`/category/${category.slug}`} className="text-sm text-slate-400 transition hover:text-emerald-400">
                    {category.name}
                  </Link>
                </li>
              ))
            ) : (
              <li>
                <Link to="/shop" className="text-sm text-slate-400 transition hover:text-emerald-400">
                  Shop all products
                </Link>
              </li>
            )}
          </ul>
        </nav>

        <div className="lg:col-span-2">
          <h3 className="text-sm font-bold tracking-wide text-white uppercase">Contact us</h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-400">
            <li className="flex items-start gap-2.5">
              <MapPin size={16} className="mt-0.5 shrink-0 text-emerald-400" />
              <span>{SITE.address}</span>
            </li>
            <li>
              <a href={`tel:${SITE.whatsappNumber}`} className="flex items-center gap-2.5 transition hover:text-emerald-400">
                <Phone size={16} className="shrink-0 text-emerald-400" />
                {SITE.supportPhone}
              </a>
            </li>
            <li>
              <a href={whatsappUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 transition hover:text-emerald-400">
                <MessageCircle size={16} className="shrink-0 text-emerald-400" />
                Chat on WhatsApp
              </a>
            </li>
            <li>
              <a href={`mailto:${SITE.supportEmail}`} className="flex items-center gap-2.5 transition hover:text-emerald-400">
                <Mail size={16} className="shrink-0 text-emerald-400" />
                {SITE.supportEmail}
              </a>
            </li>
            <li className="flex items-center gap-2.5">
              <Clock size={16} className="shrink-0 text-emerald-400" />
              {SITE.supportHours}
            </li>
          </ul>
        </div>
      </div>

      {/* Bottom bar: copyright + payment badges */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-5 sm:px-6 md:flex-row">
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} {SITE.name}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2" aria-label="Accepted payment methods">
            {paymentMethods.map((method) => (
              <span
                key={method}
                className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold tracking-wide text-slate-300"
              >
                {method}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
