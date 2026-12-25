import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in · GameHub PRO"
};

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect("/home");

  return (
    <main className="authpage">
      <section className="panel authcard">
        <span className="eyebrow">GAMEHUB PRO · ACCOUNT</span>
        <h1>Sign in to GameHub</h1>
        <p className="muted">Your wishlist, cart, event RSVPs, chat messages and AI assistant are tied to your account.</p>
        <AuthForm />
        <p className="authswitch">
          Just browsing? <Link href="/home">Continue as guest</Link>
        </p>
      </section>
    </main>
  );
}
