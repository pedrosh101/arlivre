import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import Navbar from "./components/navbar";
import { listMenuCollections } from "@/server/services/collections";

const font = Space_Grotesk({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Editora Ar Livre",
    template: "%s - Editora Ar Livre",
  },
  description: "Ar Livre Edições",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const menuCollections = await listMenuCollections();

  return (
    <html lang="pt-BR">
      <body className={font.className}>
        <Navbar collections={menuCollections} />
        <main className="flex min-h-screen flex-col text-black">{children}</main>
        <footer className="bg-lime-400 px-4 py-6 text-center text-sm text-black">
          © {new Date().getFullYear()} Ar Livre Edições
        </footer>
      </body>
    </html>
  );
}
