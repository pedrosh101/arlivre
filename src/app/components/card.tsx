import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface CardProps {
  href: string;
  img: string;
  title: string;
  price?: string;
  action: string;
}

// As informações ficam sempre no HTML. Em telas com mouse elas aparecem no hover
// (ou com o foco do teclado); em telas de toque, que não têm hover, ficam visíveis.
export default function Card({ href, img, title, price, action }: CardProps) {
  return (
    <Link
      href={href}
      className="group relative block aspect-[2/3] overflow-hidden bg-black/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-400"
    >
      <Image
        src={img}
        alt={title}
        fill
        sizes="(max-width: 1024px) 50vw, 25vw"
        className="object-cover"
      />
      <div className="absolute inset-x-0 bottom-0 flex h-1/2 flex-col justify-end bg-gradient-to-t from-clr2 from-35% to-transparent p-3 text-black transition-opacity duration-300 motion-reduce:transition-none [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-visible:!opacity-100 sm:p-4">
        <span className="mb-1 flex items-center gap-1 text-xs font-medium uppercase italic text-lime-300 [text-shadow:0_1px_2px_rgb(0_0_0/0.8)]">
          {action} <ArrowRight size={14} aria-hidden />
        </span>
        <div className="flex flex-wrap items-end justify-between gap-x-3">
          <h3 className="line-clamp-3 min-w-0 flex-1 text-sm font-bold leading-tight sm:text-base 2xl:text-xl">
            {title}
          </h3>
          {price && <span className="text-sm font-medium">{price}</span>}
        </div>
      </div>
    </Link>
  );
}
