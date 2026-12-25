import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found · GameHub PRO"
};

export default function NotFound() {
  return (
    <main className="authpage">
      <section className="panel authcard">
        <span className="eyebrow">ERROR 404</span>
        <h1>Page not found</h1>
        <p className="muted">That screen is not part of GameHub PRO. Check the address, or head back to the dashboard.</p>
        <Link className="primary" href="/home">Back to Home</Link>
      </section>
    </main>
  );
}
