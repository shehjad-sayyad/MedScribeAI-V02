import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { publicPages } from "@/lib/public-pages";

type Props = { params: Promise<{ slug: string[] }> };

async function resolvePage({ params }: Props) {
  const path = (await params).slug.join("/");
  if (!Object.hasOwn(publicPages, path)) notFound();
  return publicPages[path as keyof typeof publicPages];
}

export function generateStaticParams() {
  return Object.keys(publicPages).map((path) => ({ slug: path.split("/") }));
}

export const dynamicParams = false;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await resolvePage(props);
  return {
    title: page.title,
    description: page.summary,
    openGraph: { title: page.title, description: page.summary },
  };
}

export default async function PublicPage(props: Props) {
  const page = await resolvePage(props);
  return (
    <article className="wrap min-h-[55vh] py-16 sm:py-24">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        {page.title}
      </h1>
      <p className="mt-4 text-xl font-medium">{page.summary}</p>
      <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
        {page.body}
      </p>
      <ul className="mt-8 flex flex-wrap gap-3">
        {page.links.map(([href, label]) => (
          <li key={href}>
            <Link className="button button-outline" href={href}>
              {label}
              <ArrowRight size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
