"use client";

import { BackButton } from "@rit/peereval-components";
import DemoPage from "../implementation/page";
import { useRouter } from "next/navigation";


export default function TeamBuilderDemoPage() {
    const router = useRouter();

    return (
        <div className="p-4">
            <BackButton onClick={() => router.push("/demo")} />
            <h2 className="mb-4 text-xl font-semibold">
                TeamBuilder Components
            </h2>
            <DemoPage />
        </div>
    )
}