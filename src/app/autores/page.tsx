import { getFeaturedAuthorInfo } from "@/server/services/authors";
import AuthorsClient from "./authors-client";

export const metadata = { title: "Autores" };

export const revalidate = 3600;

export default async function Autores() {
  const authorInfo = await getFeaturedAuthorInfo();
  return <AuthorsClient authorInfo={authorInfo} />;
}
