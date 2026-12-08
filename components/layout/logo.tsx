import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Image
      src="/logo-cleanerfumi.png"
      alt="Cleanerfumi"
      width={592}
      height={487}
      className={cn("h-auto w-auto max-w-full object-contain", className)}
    />
  );
}
