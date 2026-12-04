import type { ReactNode } from "react";
import "./styles.css";

export const metadata = { title: "Rekonsiliasi Finance | NNS", description: "Verifikasi mutasi operasional cabang." };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
