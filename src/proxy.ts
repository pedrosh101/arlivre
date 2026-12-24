import { withAuth } from "next-auth/middleware";

// Primeira barreira: sem cookie de login válido, /admin redireciona para /login.
// A checagem de verdade (conta ativa, sessão não derrubada) é feita no servidor
// por requireAdmin(), em cada página e ação.
export default withAuth({
  pages: { signIn: "/login" },
  callbacks: { authorized: ({ token }) => token?.role === "ADMIN" },
});

export const config = { matcher: ["/admin/:path*"] };
