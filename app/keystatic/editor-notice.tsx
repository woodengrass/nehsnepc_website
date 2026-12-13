import Link from 'next/link';

export default function EditorNotice({ detail, loading = false }: { detail: string; loading?: boolean }) {
  return (
    <main
      lang="zh-TW"
      data-keystatic-unavailable={loading ? undefined : ''}
      className="mx-auto flex min-h-svh max-w-144 flex-col justify-center gap-4 px-6 py-12"
    >
      <h1 className="text-2xl font-bold">{loading ? '正在載入編輯器' : '編輯器暫時無法使用'}</h1>
      <p className="leading-[1.8]" role={loading ? 'status' : undefined}>{detail}</p>
      <Link href="/admin" prefetch={false} className="w-fit underline underline-offset-4">
        返回編輯入口
      </Link>
    </main>
  );
}
