import type { Metadata } from "next";
import "./globals.css";
import { TelemetryTracker } from "@/components/TelemetryTracker";

export const metadata: Metadata = {
  title: "YOB.POS — Punto de Venta en la Nube para Costa Rica",
  description:
    "YOB.POS es el sistema punto de venta multi-comercio para pulperías, abarrotes y tiendas de ropa en Costa Rica. Hacienda v4.4, CABYS, SINPE Móvil y control de caja.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <TelemetryTracker />
        {children}
      </body>
    </html>
  );
}
