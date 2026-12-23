import type { Metadata } from 'next';
import PhotoHunt from '@/components/tools/hunt/PhotoHunt';

export const metadata: Metadata = {
  title: '拍目標物',
  description: '攝影社校園尋寶：找到照片中的物品，對準角度，拍下你的答案。',
  alternates: { canonical: '/tools/photo-hunt' },
};

export default function PhotoHuntPage() {
  return <PhotoHunt />;
}
