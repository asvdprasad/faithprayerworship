import { redirect } from "next/navigation";
import { addSongLanguage } from "@/app/actions/songLanguageActions";
import AuthGuard from "@/app/components/AuthGuard";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { listSongLanguages } from "@/app/lib/songLanguageRepository";

type PageProps = {
  searchParams: Promise<{ message?: string; success?: string }>;
};

export default async function SongLanguagesPage({ searchParams }: PageProps) {
  const user = await getAuthenticatedUser();
  if (user?.role !== "admin") {
    redirect(user ? "/" : "/login");
  }

  const [languages, query] = await Promise.all([
    listSongLanguages(),
    searchParams,
  ]);

  async function submitLanguage(formData: FormData) {
    "use server";

    const result = await addSongLanguage(formData);
    const params = new URLSearchParams({
      message: result.message,
      success: result.success ? "1" : "0",
    });
    redirect(`/admin/songs/languages?${params.toString()}`);
  }

  return (
    <AuthGuard requiredRole="admin">
      <div className="space-y-6">
        <section className="rounded-2xl bg-white p-6 shadow">
          <h1 className="text-2xl font-bold text-blue-900">
            Manage Song Languages
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Add languages for the future song library.
          </p>
          <form action={submitLanguage} className="mt-4 space-y-4">
            <div>
              <label htmlFor="language-id" className="block text-sm font-medium">
                Language ID
              </label>
              <input
                id="language-id"
                name="id"
                type="text"
                required
                maxLength={64}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                placeholder="e.g. english"
                aria-describedby="language-id-help"
                className="mt-1 min-h-11 w-full rounded border px-3 py-2"
              />
              <p id="language-id-help" className="mt-1 text-sm text-gray-600">
                Lowercase letters and numbers, separated by single hyphens.
              </p>
            </div>
            <div>
              <label htmlFor="language-label" className="block text-sm font-medium">
                Language label
              </label>
              <input
                id="language-label"
                name="label"
                type="text"
                required
                maxLength={100}
                placeholder="e.g. English"
                className="mt-1 min-h-11 w-full rounded border px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="rounded bg-blue-900 px-4 py-2 text-white hover:bg-blue-800"
            >
              Add language
            </button>
            {typeof query.message === "string" && query.message ? (
              <p
                role="status"
                className={`text-sm ${query.success === "1" ? "text-green-600" : "text-red-600"}`}
              >
                {query.message}
              </p>
            ) : null}
          </form>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow">
          <h2 id="existing-languages-heading" className="text-xl font-semibold text-blue-900">
            Existing languages
          </h2>
          {languages.length === 0 ? (
            <p className="mt-4 text-gray-600">No song languages exist yet.</p>
          ) : (
            <div className="mt-4 overflow-hidden rounded-xl border border-gray-200">
              <table
                aria-labelledby="existing-languages-heading"
                className="w-full table-fixed text-left text-sm"
              >
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Language</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Language ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {languages.map((language) => (
                    <tr key={language.id} className="even:bg-gray-50/50">
                      <th scope="row" className="px-4 py-3 font-semibold text-blue-900 [overflow-wrap:anywhere]">
                        {language.label}
                      </th>
                      <td className="px-4 py-3 text-gray-600 [overflow-wrap:anywhere]">
                        {language.id}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AuthGuard>
  );
}
