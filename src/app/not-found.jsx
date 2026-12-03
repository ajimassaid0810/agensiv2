import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-4xl font-bold text-slate-900">404</div>
        <h1 className="mt-2 text-lg font-semibold text-slate-800">
          Halaman Tidak Ditemukan
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Halaman yang Anda cari belum tersedia atau telah dipindahkan.
        </p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    </main>
  );
}

