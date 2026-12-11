/**
 * Component Showcase Homepage
 * 
 * Entry point for the RIT shared component demonstration application.
 * 
 * Provides access to the existing TeamBuilder component showcase
 * and the PeerEval component showcase.
 * 
 * Each application's components are demonstrated independently 
 * through their respective showcase pages.
 */
import  DemoPage  from "./implementation/page";
import Link from "next/link";

export default function Home() {
  return (
    <main>
      <div className="flex items-center justify-between border-b m-4 p-4">
        <h1 className="font-semibold">
          COMPS Demo App - HomePage
        </h1>
      </div>
      <div className="m-4 grid grid-cols-1 gap-4">
          <Link href="/peereval" className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
          Explore PeerEval Components
          </Link>
          <Link href="/teambuilder" className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
          Explore Teambuilder Components
          </Link>
          <Link href="/shibboleth" className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
          Explore Shibboleth Service
          </Link>
      </div>
    </main>
  );
}
