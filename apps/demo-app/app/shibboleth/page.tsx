"use client";

import { BackButton } from "@rit/peereval-components";
import { useRouter } from "next/navigation";

export default function ShibbolethDemoPage() {
    const router = useRouter();
    const example = {
        ok: true,
        user: {
            id: "jd1234",
            email: "jd1234@rit.edu",
            givenName: "John",
            sn: "Doe",
            affiliations: [
                "ugaff",
                "ugaffstd",
                "stdaffil",
                "student"
            ]
        }
    }

    return (
        <div>
            <BackButton onClick={() => router.push("/demo")}/>
            <div className="mx-10">
                <h1> This page demos the capabilites of the auth service.</h1>
                <p>
                    The service maintains a user's session for a period after they have logged in, and allows apps from the same origin to access information about the currently logged in user, through the route auth/me.
                </p>
                <p>
                    Here is an example of what the response from auth/me should look like for an undergraduate student named John Doe:
                </p>
                <pre>
                    {JSON.stringify(example, null, 2)}
                </pre>
                <p> 
                    Since authentication relies on an external service that is strict with cross-origin,
                    this page essentially serves as pointers to those existing entities on staging and production, respectively.
                </p>
                <div className="m-4 grid grid-rows-2 gap-4 w-1/5">
                    <a
                        href="https://apps-staging.se.rit.edu/auth/me"
                        target="_blank"
                        className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                    >Check Staging</a>
                    <a
                        href="https://apps.se.rit.edu/auth/me"
                        target="_blank"
                        className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                    >Check Production</a>
                </div>
            </div>
        </div>
    )
}