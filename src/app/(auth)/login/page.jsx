import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { getSession } from "@/lib/auth";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: `Sign In | ${BRAND.name} ${BRAND.appName}`
};

// Existing maritime photograph from the project assets
const HERO_IMAGE = "/images/ship-owners/Cruise%20ship.avif";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect("/partners");
  }

  const year = new Date().getFullYear();

  return (
    <main className="relative flex min-h-screen overflow-hidden bg-[#F4F7F5]">
      {/* Decorative BringAs green shapes (right side, behind the card) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
        <div
          className="absolute bottom-0 right-0 h-[30%] w-[40%] bg-bringas-dark"
          style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}
        />
        <div
          className="absolute bottom-0 right-0 h-[21%] w-[32%] bg-bringas"
          style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}
        />
        <div
          className="absolute bottom-0 right-0 h-[12%] w-[22%] bg-bringas-light/80"
          style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}
        />
      </div>

      {/* LEFT PANEL – maritime background */}
      <section
        aria-label={BRAND.tagline}
        className="relative hidden w-[58%] shrink-0 bg-cover lg:block"
        style={{ backgroundImage: `url('${HERO_IMAGE}')`, backgroundPosition: "62% center" }}
      >
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#06213a]/85 via-[#0a3350]/45 to-[#0B5A33]/55" />
        <div aria-hidden="true" className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-[#06213a]/40 to-transparent" />
        <div className="relative z-10 flex h-full flex-col px-12 py-12 xl:px-16">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-14 items-center justify-center rounded-xl bg-white/95 shadow-md">
              <img src={BRAND.mark} alt="" className="h-8 w-auto" />
            </span>
            <span className="text-[34px] font-bold leading-none tracking-tight text-white">{BRAND.name}</span>
          </div>
          <p className="mt-7 max-w-[250px] text-xl font-medium leading-snug text-white/95">{BRAND.tagline}</p>
          <span aria-hidden="true" className="mt-4 block h-1 w-20 rounded-full bg-bringas-light" />
          <p className="mt-auto text-[11px] text-white/70">
            &copy; {year} {BRAND.name}. All rights reserved.
          </p>
        </div>
      </section>

      {/* RIGHT PANEL – login card (overlaps the photograph on large screens) */}
      <section className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 lg:-ml-[11%] lg:items-start">
        <LoginForm brand={{ name: BRAND.name, appName: BRAND.appName, logo: BRAND.logo }} />
        <p className="mt-6 text-center text-[11px] text-slate-500 lg:hidden">
          &copy; {year} {BRAND.name}. All rights reserved.
        </p>
      </section>
    </main>
  );
}
