import { useContext, useState } from "react";
import { LoadingContext } from "@/App";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X } from "lucide-react";

const navItems = [
  { label: "Services", href: "#services" },
  { label: "Portfolio", href: "#work" },
  { label: "Reviews", href: "#reviews" },
  { label: "Contact", href: "#contact" },
];

const Header = () => {
  const { isLoading } = useContext(LoadingContext);
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (e: React.MouseEvent, href: string) => {
    setMobileOpen(false);
    e.preventDefault();
    if (href === "#") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 pointer-events-none">
      <AnimatePresence>
        {!isLoading && (
          <motion.nav
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="w-full px-[max(20px,4vw)] py-6 flex items-center justify-between pointer-events-auto"
          >
            <a
              href="#"
              onClick={(e) => go(e, "#")}
              className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#ECE8F1] cursor-target"
            >
              <span className="w-[7px] h-[7px] rotate-45 bg-[#ECE8F1] inline-block" />
              WolvDoesStuff
            </a>

            <div className="flex items-center gap-8">
              <ul className="hidden md:flex items-center gap-8">
                {navItems.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      onClick={(e) => go(e, item.href)}
                      className="text-[11px] text-[#ECE8F1]/60 hover:text-[#ECE8F1] transition-colors cursor-target"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>

              <a
                href="#contact"
                onClick={(e) => go(e, "#contact")}
                className="hidden sm:inline-block px-4 py-1.5 rounded-full bg-[#A595BF] hover:bg-[#B3A4CB] text-[#26232C] text-[11px] font-semibold transition-colors cursor-target"
              >
                Hire me
              </a>

              <button
                type="button"
                onClick={() => setMobileOpen((o) => !o)}
                aria-label="Toggle navigation menu"
                className="md:hidden p-1.5 rounded-full text-[#ECE8F1]/80 hover:text-white"
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileOpen && !isLoading && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="md:hidden mx-5 rounded-2xl bg-[#232129]/95 backdrop-blur-md border border-white/10 p-2 pointer-events-auto shadow-xl"
          >
            <ul className="flex flex-col">
              {navItems.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    onClick={(e) => go(e, item.href)}
                    className="block px-4 py-3 rounded-xl text-sm text-[#ECE8F1]/85 hover:bg-white/5"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
