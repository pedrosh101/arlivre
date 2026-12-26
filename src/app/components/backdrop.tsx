const PAINTING =
  "https://upload.wikimedia.org/wikipedia/commons/7/7b/Bos_met_kreupelhout_-_s0066V1962_-_Van_Gogh_Museum.jpg";

export const CONTAINER = "mx-auto w-full max-w-6xl px-4 sm:px-8 2xl:max-w-[1680px] 2xl:px-12";

export default function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="w-full flex-1 bg-cover bg-top text-white"
      style={{ backgroundImage: `linear-gradient(rgb(0 0 0 / .65), rgb(0 0 0 / .65)), url('${PAINTING}')` }}
    >
      {children}
    </div>
  );
}
