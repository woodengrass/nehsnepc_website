import type { Metadata } from 'next';

import TutorialListing from '@/components/articles/TutorialListing';
import { getAllArticles } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Tutorial',
  description: 'NEHS 攝影社教學文章 — 基礎攝影、主題攝影與社團動態。',
  alternates: { canonical: '/tutorial' }
};

export default function TutorialPage() {
  return <TutorialListing articles={getAllArticles()} />;
}
