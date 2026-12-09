"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { leerSesion } from "@/lib/api";

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  useEffect(() => {
    const ses = leerSesion();
    if (!ses) router.replace("/login");
  }, [router]);

  return <>{children}</>;
};
