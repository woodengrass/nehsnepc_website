import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import TutorialListing from '@/components/articles/TutorialListing';
import { CATEGORIES, getCategory, getArticlesByCategory, isCategoryId } from '@/lib/content';
import { BASE_OPEN_GRAPH, DEFAULT_OG_IMAGE } from '@/lib/seo';

export function generateStaticParams() {
  return CATEGORIES.map((category) => ({ category: category.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  if (!isCategoryId(category)) notFound();
  const categoryInfo = getCategory(category);
  return {
    title: categoryInfo?.label ?? 'Tutorial',
    description: categoryInfo?.description,
    alternates: {
      canonical: `/tutorial/category/${category}`
    },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      type: 'website',
      url: `/tutorial/category/${category}`,
      images: [DEFAULT_OG_IMAGE]
    }
  };
}

export default async function ArticleCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (!isCategoryId(category)) notFound();
  return <TutorialListing articles={getArticlesByCategory(category)} category={category} />;
}
