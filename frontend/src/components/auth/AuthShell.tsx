import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export const authInput = 'w-full min-h-[50px] rounded-xl border border-[#d4d1cf] bg-white px-4 py-3 text-base text-[#242221] placeholder:text-[#827e7b] outline-none transition focus:border-[#4a4745] focus:ring-2 focus:ring-[#4a4745]/20 disabled:opacity-60';
export const authButton = 'flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#373534] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#292827] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4a4745] disabled:cursor-wait disabled:opacity-60';
export const authLink = 'font-semibold text-[#413f3d] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4a4745]';

export function AuthShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="min-h-[100dvh] bg-[#faf7f6] text-[#242322] selection:bg-[#e5e1dd]" style={{ colorScheme: 'light' }}>
      <div className="mx-auto grid min-h-[100dvh] max-w-[1920px] lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="relative hidden min-h-[100dvh] flex-col justify-between overflow-hidden border-r border-[#e4e3e2] bg-[#f2ebe5] p-12 lg:flex xl:p-16">
          <Image src="/logo.png" alt="ARM Global" width={176} height={62} className="relative z-10 h-auto w-40 object-contain brightness-0" priority />
          <div className="relative z-10 max-w-xl">
            <p className="mb-6 text-xs font-semibold uppercase tracking-[0.2em] text-[#645e58]">Ecosistema ARM</p>
            <h2 className="text-5xl font-medium leading-[1.1] tracking-[-0.045em] text-[#242322] xl:text-6xl">Personas y equipos,<br /><span className="text-[#6b645d]">en un solo lugar.</span></h2>
            <p className="mt-6 max-w-sm text-base leading-7 text-[#66615d]">El espacio de trabajo de ARM Global para conectar, organizar y avanzar juntos.</p>
          </div>
          <p className="relative z-10 text-sm text-[#6e6a66]">ARM Global · Ecosistema interno</p>
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-32 h-[480px] w-[480px] rounded-full border border-[#dfdcda]" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-16 h-[350px] w-[350px] rounded-full border border-[#dfdcda]" />
        </aside>
        <section className="flex min-h-[100dvh] min-w-0 flex-col px-5 pb-3 pt-5 sm:px-10 sm:py-10 lg:px-16 xl:px-24">
          <div className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-4 lg:justify-end">
            <Image src="/logo.png" alt="ARM Global" width={126} height={44} className="h-auto w-28 brightness-0 sm:w-32 lg:hidden" priority />
            <span className="hidden text-right text-xs font-medium tracking-wide text-[#6f6a66] sm:block">Ecosistema ARM</span>
          </div>
          <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-5 sm:py-14">
            <div className="sm:rounded-[20px] sm:border sm:border-[#e5e3e1] sm:bg-white sm:p-8 sm:shadow-[0_12px_40px_rgba(31,55,41,0.05)] lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
              <p className="mb-3 hidden text-[11px] font-semibold uppercase sm:block tracking-[0.18em] text-[#6e6965]">Acceso al ecosistema</p>
              <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">{title}</h1>
              <p className="mb-5 mt-1.5 text-sm leading-5 text-[#6c6864] sm:mb-9 sm:mt-3 sm:leading-6">{description}</p>
              {children}
            </div>
          </div>
          <footer className="text-center text-xs leading-6 text-[#726e6a]"><span className="hidden sm:inline">ARM Global · Hecho para nuestra comunidad<br /></span><Link href="/politicas" className="inline-flex min-h-[40px] items-center underline-offset-4 sm:min-h-0 hover:underline focus-visible:outline focus-visible:outline-2">Privacidad y condiciones</Link></footer>
        </section>
      </div>
    </main>
  );
}
