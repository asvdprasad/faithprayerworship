import Image from "next/image";
import Link from "next/link";
import "./globals.css";
import DateTimeBox from "./components/DateTimeBox";
import ContextualSidebar from "./components/ContextualSidebar";
import IdleLogout from "./components/IdleLogout";
import RoleBasedMenu from "./components/RoleBasedMenu";
import TopBarSearch from "./components/TopBarSearch";
import UserSessionBox from "./components/UserSessionBox";
import WeatherBox from "./components/WeatherBox";
import MyChurchCard from "./components/MyChurchCard";
import { getAuthenticatedUser } from "./lib/serverAuth";
import { readChurchUrl } from "./lib/churchSettings";
import { listSongLanguages } from "./lib/songLanguageRepository";

export const metadata = {
  title: "Faith Prayer Worship",
  description: "Faith, prayer, worship, and spiritual notes",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getAuthenticatedUser();
  const languages = await listSongLanguages();
  const churchUrl = await readChurchUrl();
  const ownerChannel =
    user?.role === "owner" && user.youtubeChannelUrl
      ? { username: user.username, url: user.youtubeChannelUrl }
      : undefined;

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f7f6f1] text-[#24352f] antialiased">
        <IdleLogout />
        <div className="flex min-h-screen flex-col">
          <a
            href="#main-content"
            className="sr-only z-50 rounded-md bg-white p-3 text-[#193f38] focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
          >
            Skip to content
          </a>

          <header className="site-header sticky top-0 z-30 border-b border-[#e7e5dc] bg-[#fffefa]/95 shadow-sm backdrop-blur">
            <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href="/"
                  className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#426f5c]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e8efe7] text-[#315d4d]">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-6 w-6"
                      fill="none"
                    >
                      <path
                        d="M12 3v18M6 9h12"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-base font-bold tracking-tight text-[#233c33] sm:text-xl">
                      Faith Prayer Worship
                    </span>
                    <span className="hidden text-xs text-[#68756d] sm:block">
                      Hope, reflection, and worship for everyday life
                    </span>
                  </span>
                </Link>

                <div className="flex items-center gap-2 xl:hidden">
                  <UserSessionBox />
                  <details className="relative">
                    <summary className="cursor-pointer list-none rounded-xl border border-[#dce3db] bg-white px-3 py-2 text-sm font-medium text-[#315d4d] hover:bg-[#f2f5f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426f5c]">
                      Menu
                    </summary>
                    <div className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-[#e7e5dc] bg-white p-3 shadow-xl">
                      <RoleBasedMenu mobile ownerChannel={ownerChannel} />
                    </div>
                  </details>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center xl:justify-end">
                <div className="hidden xl:block">
                  <RoleBasedMenu ownerChannel={ownerChannel} />
                </div>
                <TopBarSearch />
                <div className="hidden xl:block">
                  <UserSessionBox />
                </div>
              </div>
            </div>
          </header>

          <section
            aria-label="Faith Prayer Worship"
            className="relative isolate mx-auto h-[120px] w-full max-w-7xl overflow-hidden sm:h-[160px] lg:h-[200px]"
          >
            <Image
              src="/images/faith-prayer-worship-sunset.png"
              alt="People praying and worshipping at sunset"
              fill
              preload
              sizes="100vw"
              className="object-cover object-center"
            />
          </section>

          <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[14rem_minmax(0,1fr)_17rem] lg:gap-8">
            <main
              id="main-content"
              className="order-1 min-w-0 lg:order-2 lg:col-start-2 lg:row-start-1"
            >
              {children}
            </main>

            <ContextualSidebar languages={languages} />

            <aside
              aria-label="Today"
              className="order-3 grid content-start gap-4 sm:grid-cols-2 lg:col-start-3 lg:row-start-1 lg:block lg:space-y-4"
            >
              <DateTimeBox />
              <WeatherBox />
              <MyChurchCard url={churchUrl} />
            </aside>
          </div>

          <footer className="border-t border-[#e7e5dc] bg-[#fffefa]">
            <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 text-sm text-[#68756d] sm:px-6">
              <Image
                src="/images/paas-logo.png"
                alt="PAAS logo"
                width={84}
                height={56}
                className="shrink-0 mix-blend-multiply"
              />
              <div className="flex flex-1 flex-col gap-1 md:flex-row md:items-center md:justify-between">
                <p className="font-medium text-[#315d4d]">Faith Prayer Worship</p>
                <p>A welcoming place for faith, prayer, and worship.</p>
              </div>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
