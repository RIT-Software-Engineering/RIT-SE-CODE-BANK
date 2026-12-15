// NOTE: Copy & paste this as a starting point for any demo page.

"use client";

import { BackButton } from "@rit/peereval-components";
import { useRouter } from "next/navigation";

export default function TemplatePage() {
    const router = useRouter()
    return (
        <div>
            <BackButton onClick={() => router.push("/")} />
        </div>
    )
}