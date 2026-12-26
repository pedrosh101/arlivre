"use client";
import React, { useState } from "react";

import { motion, type Variants } from "framer-motion";
import Image from "next/image";
import Backdrop from "../components/backdrop";
import { AuthorInfo } from "../../../types/index";


function AuthorsClient({ authorInfo }: { authorInfo: AuthorInfo }) {
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(null);

  const autor = selectedAuthor ? authorInfo[selectedAuthor] : null;

  // A ordem vem do banco (campo "ordem" de cada autor em destaque).
  const authors = Object.keys(authorInfo);

  const handleAuthorClick = (author: string) => {
    setSelectedAuthor(author);
  };

  const variants: Variants = {
    animate: {
      scale: [1, 1.2, 1],
      transition: {
        duration: 2.5,
        repeat: Infinity,
        ease: "easeInOut",
      },
    },
  };

  return (
    <>
      <main className="flex sm:flex-row flex-col bg-clr3 text-lg text-black w-full">
        {/* Lado esquerdo */}
        <div className="flex-1 bg-clr3 relative flex items-center justify-center">
          <svg className="w-full sm:h-[100vh] h-[60vh]" viewBox="0 0 400 400">
            {[...Array(26)].map((_, index) => (
              <motion.circle
                key={index}
                cx="250"
                cy="150"
                r={100 + index * 10}
                fill="none"
                stroke="#DB68DB"
                strokeWidth=".8"
                variants={variants}
                initial="initial"
                animate="animate"
                whileHover={{ scale: 1.4 }}
                onClick={() => {
                  const alvo = authors[index % Math.min(3, authors.length)];
                  if (alvo) handleAuthorClick(alvo);
                }}
              />
            ))}
            {authors.map((author, index) => (
              <text
                key={index}
                x="250"
                y={120 + index * 30}
                textAnchor="middle"
                alignmentBaseline="middle"
                fill="white"
                fontSize="16px"
                fontWeight="bold"
                className="cursor-pointer tracking-wider"
                onClick={() => handleAuthorClick(author)}
              >
                {author}
              </text>
            ))}
          </svg>
        </div>

        {/* Lado direito */}
        <div className="flex flex-1">
          <Backdrop>
            <div className="flex h-full min-h-[60vh] items-center justify-center p-6 sm:p-10" aria-live="polite">
              {autor ? (
                <article className="w-full max-w-xl border-l-4 border-clr2 bg-clr3/90 p-6 sm:p-10">
                  {autor.image && (
                    <div className="relative mb-6 h-48 w-48 overflow-hidden rounded-full border-2 border-lime-400">
                      <Image src={autor.image} alt={autor.name} fill sizes="192px" className="object-cover" />
                    </div>
                  )}
                  <h2 className="mb-4 text-3xl font-bold text-lime-400">{autor.name}</h2>
                  <p className="text-base leading-relaxed">{autor.text}</p>
                </article>
              ) : (
                <p className="text-xl text-white">Escolha um autor para ler sobre ele.</p>
              )}
            </div>
          </Backdrop>
        </div>
      </main>
    </>
  );
}

export default AuthorsClient;
