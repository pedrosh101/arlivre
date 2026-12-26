import Backdrop, { CONTAINER } from "../components/backdrop";


import Image from "next/image";
import Logo from "../../../public/img/logo.jpg";

export const metadata = { title: "Apresentação" };

const ArLivre = () => {
  return (
    <Backdrop>
      <div className={`${CONTAINER} grid items-center gap-10 py-12 md:grid-cols-[2fr_3fr] md:py-24`}>
        <div className="relative mx-auto aspect-square w-full max-w-md">
          <Image src={Logo} alt="Logo da Ar Livre" fill sizes="(max-width: 768px) 100vw, 448px" className="object-cover" />
        </div>
        <div className="border-l-4 border-clr2 bg-clr3/90 p-6 sm:p-10">
          <h1 className="mb-6 text-3xl font-bold text-lime-400 lg:text-5xl">Apresentação</h1>
          <p className="max-w-prose text-lg leading-relaxed">
            Tem como projeto coleções dedicadas a ensaios sobre arte, política, cultura do presente, narrativas e escritas
            performáticas norteadas por traços de experimentalidade/criação de linguagens. Orienta-se sob o signo das
            histórias da cultura e da literatura na contemporaneidade.
          </p>
        </div>
      </div>
    </Backdrop>
  );
};

export default ArLivre;
