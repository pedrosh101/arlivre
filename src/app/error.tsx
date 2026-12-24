"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center space-y-6 bg-clr3 px-4 text-center text-white">
      <h1 className="text-4xl">Algo deu errado</h1>
      <p className="text-base">
        Não foi possível carregar o conteúdo agora. Tente novamente em instantes.
      </p>
      <button
        onClick={() => reset()}
        className="bg-clr1 hover:bg-pink-400 text-black py-2 px-4 rounded-sm shadow-md"
      >
        Tentar de novo
      </button>
    </div>
  );
}
