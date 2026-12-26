import Backdrop, { CONTAINER } from "../components/backdrop";

export const metadata = { title: "Comitê Editorial" };

const MEMBROS = ["Ellen Amaral", "Lucas Miyazaki", "Mauricio Salles Vasconcelos", "Pedro Magalia", "Tiago Cfer"];

const Comite = () => (
  <Backdrop>
    <div className={`${CONTAINER} py-12 md:py-24`}>
      <h1 className="mb-10 text-3xl font-bold text-lime-400 lg:text-5xl">Comitê Editorial</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MEMBROS.map((nome) => (
          <li key={nome} className="border-l-4 border-clr2 bg-clr3/90 p-6 text-xl font-bold">
            {nome}
          </li>
        ))}
      </ul>
    </div>
  </Backdrop>
);

export default Comite;
