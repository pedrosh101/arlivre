"use client";
import React, { useState } from "react";

import { motion, type Variants } from "framer-motion";
import Image from "next/image";
import { AuthorInfo } from "../../../types/index";


function AuthorsClient({ authorInfo }: { authorInfo: AuthorInfo }) {
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(null);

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
                className="cursor-pointer font-agrandir tracking-wider"
                onClick={() => handleAuthorClick(author)}
              >
                {author}
              </text>
            ))}
          </svg>
        </div>

        {/* Lado direito */}
        <div className="flex-1 bg-clr3 text-white p-8 flex flex-col  justify-center">
          {selectedAuthor ? (
            <div className="flex flex-col items-center space-y-4">
              {authorInfo[selectedAuthor].image && (
                <div className="relative h-64 w-64 rounded-full overflow-hidden">
                  <Image
                    src={authorInfo[selectedAuthor].image}
                    alt={selectedAuthor}
                    fill
                    sizes="256px"
                    className="object-cover"
                  />
                </div>
              )}
              <h1 className="text-3xl mb-4">
                {authorInfo[selectedAuthor].name}
              </h1>
              <p className="text-base">{authorInfo[selectedAuthor].text}</p>
            </div>
          ) : (
            ""
          )}
        </div>
      </main>
    </>
  );
}

export default AuthorsClient;
