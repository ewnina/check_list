import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center gap-6 bg-background p-6">
      <Logo className="mx-auto w-40" />
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
