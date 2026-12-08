import Link from "next/link";
import { Suspense } from "react";
import { AuthButton } from "@/components/auth-button";

export default function FumiLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <nav className="border-b h-14 flex items-center">
        <div className="w-full max-w-4xl mx-auto flex justify-between items-center px-4 text-sm">
          <div className="flex gap-5 items-center">
            <Link href="/solicitudes" className="font-bold">Cleanerfumi</Link>
            <Link href="/solicitudes" className="hover:underline">Solicitudes</Link>
          </div>
          <Suspense>
            <AuthButton />
          </Suspense>
        </div>
      </nav>
      <main className="w-full max-w-4xl mx-auto p-4 flex flex-col gap-6">{children}</main>
    </div>
  );
}
