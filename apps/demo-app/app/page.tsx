import Link from "next/link";

const destinations = [
  {
    href: "/peereval",
    title: "PeerEval Components",
    description: "Explore project management, peer selection, assessment creation, and feedback workflows.",
    label: "Open PeerEval",
  },
  {
    href: "/teambuilder",
    title: "TeamBuilder Components",
    description: "Explore reusable team, community, and user management components.",
    label: "Open TeamBuilder",
  },
  {
    href: "/shibboleth",
    title: "Shibboleth Service",
    description: "View the authentication service information and environment links.",
    label: "Explore authentication",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">RIT Software Engineering</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">COMPs Demo App</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            A shared workspace for discovering and trying reusable components from the RIT Software Engineering applications.
          </p>
        </div>
      </header>
      <section className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-6 py-10 md:grid-cols-3">
        {destinations.map((destination) => (
          <Link
            key={destination.href}
            href={destination.href}
            className="group flex min-h-56 flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
          >
            <h2 className="text-xl font-semibold">{destination.title}</h2>
            <p className="mt-3 flex-1 text-sm leading-6 text-slate-600">{destination.description}</p>
            <span className="mt-6 text-sm font-semibold text-blue-700">{destination.label} <span aria-hidden="true">→</span></span>
          </Link>
        ))}
      </section>
    </main>
  );
}
