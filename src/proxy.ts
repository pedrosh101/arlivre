import { withAuth } from "next-auth/middleware";

// Next 16: "middleware" passou a se chamar "proxy".
// Protege apenas as rotas listadas no matcher.
export default withAuth({
  pages: { signIn: "/api/auth/signin" },
});

export const config = { matcher: ["/conta"] };
