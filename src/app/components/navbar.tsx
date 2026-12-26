"use client";

import { useEffect, useState } from "react";
import { CONTAINER } from "./backdrop";
import Image from "next/image";
import Link from "next/link";
import LogoNav from "../../../public/img/logonav.png";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Menu, X } from "lucide-react";
import type { MenuCollection } from "../../../types/index";

const Navbar = ({ collections }: { collections: MenuCollection[] }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Com a gaveta aberta: Esc fecha e a página de trás não rola.
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsMobileMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen]);

  const dropdownLinks = {
    // Vem do banco (painel > Coleções): texto, ordem e quais aparecem no menu.
    colecoes: collections.map((c) => ({ href: `/colecoes/${c.slug}`, label: c.label })),
    sobre: [
      { href: "/ar-livre", label: "Apresentação" },
      { href: "/autores", label: "Autores" },
      { href: "/comite-editorial", label: "Comitê Editorial" },
    ],
  };

  return (
    <header className="w-full bg-lime-400 text-black">
      <div className={`${CONTAINER} flex items-center justify-between gap-6 py-3`}>
        <Link href="/" aria-label="Ar Livre Edições, página inicial">
          <Image src={LogoNav} alt="" width={64} height={122} className="h-12 w-auto" />
        </Link>
        <button
          className="lg:hidden"
          aria-label={isMobileMenuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={isMobileMenuOpen}
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>

      {/* Desktop Menu */}
      <nav className="hidden items-center gap-12 text-sm font-medium lg:flex">
        <DropdownMenu>
          <DropdownMenuTrigger className="cursor-pointer hover:underline underline-offset-4">
            Coleções
          </DropdownMenuTrigger>
          <DropdownMenuContent className="bg-clr3 text-white w-96 py-2 mt-1 rounded shadow-lg">
            {dropdownLinks.colecoes.map((link, index) => (
              <DropdownMenuItem key={index} asChild>
                <Link
                  href={link.href}
                  className="block px-4 py-2 hover:bg-clr3/5"
                >
                  {link.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Link href="/colecoes/virus" className="underline-offset-4 hover:underline">
          Série Vírus (Editora Córrego)
        </Link>

        <Link href="/revista" className="underline-offset-4 hover:underline">
          Revista Ar Livre
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger className="cursor-pointer hover:underline underline-offset-4">
            Sobre
          </DropdownMenuTrigger>
          <DropdownMenuContent className="bg-clr3 text-white w-40 py-2 mt-1 rounded shadow-lg">
            {dropdownLinks.sobre.map((link, index) => (
              <DropdownMenuItem key={index} asChild>
                <Link
                  href={link.href}
                  className="block px-4 py-2 hover:bg-clr3/5"
                >
                  {link.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
      </div>

      {/* Mobile Menu */}
      <div
        className={`fixed inset-0 z-50 transition-[visibility] duration-300 lg:hidden ${isMobileMenuOpen ? "visible" : "invisible"}`}
      >
        <div
          aria-hidden
          onClick={() => setIsMobileMenuOpen(false)}
          className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ${isMobileMenuOpen ? "opacity-100" : "opacity-0"}`}
        />
        <nav
          aria-label="Menu"
          onClick={(e) => (e.target as HTMLElement).closest("a") && setIsMobileMenuOpen(false)}
          className={`absolute inset-y-0 right-0 flex w-4/5 max-w-sm flex-col space-y-6 overflow-y-auto bg-clr3 py-4 text-white shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none ${isMobileMenuOpen ? "translate-x-0" : "translate-x-full"}`}
        >
          <button
            aria-label="Fechar menu"
            className="self-end px-4"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <X size={24} />
          </button>
          <div>
            <span className="block px-4 py-2 font-semibold">Coleções</span>
            {dropdownLinks.colecoes.map((link, index) => (
              <Link
                key={index}
                href={link.href}
                className="block px-6 py-2 hover:bg-clr3/5"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <Link
            href="/colecoes/virus"
            className="block px-4 py-2 font-semibold hover:text-gray-200"
          >
            Série Vírus (Editora Córrego)
          </Link>
          <Link
            href="/revista"
            className="block px-4 py-2 font-semibold hover:text-gray-200"
          >
            Revista Ar Livre
          </Link>
          <div>
            <span className="block px-4 py-2 font-semibold">Sobre</span>
            {dropdownLinks.sobre.map((link, index) => (
              <Link
                key={index}
                href={link.href}
                className="block px-6 py-2 hover:bg-clr3/5"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
};

export default Navbar;
