import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center space-y-6 bg-clr3 px-4 text-center text-white">
      <h1 className="text-4xl">Página não encontrada</h1>
      <p className="text-base">
        O endereço não existe ou o conteúdo foi retirado do site.
      </p>
      <Link
        href="/"
        className="bg-clr1 hover:bg-pink-400 text-black py-2 px-4 rounded-sm shadow-md"
      >
        Voltar para o início
      </Link>
    </div>
  );
}
