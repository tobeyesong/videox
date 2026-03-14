"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import Upload from "./upload";

export default function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string>("");
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    if (!auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });

    return () => unsubscribe();
  }, []);

  async function handleGoogleSignIn() {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setAuthError("Missing Firebase env vars. Configure NEXT_PUBLIC_FIREBASE_*.");
      return;
    }

    try {
      setIsPending(true);
      setAuthError("");
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sign-in failed";
      setAuthError(message);
    } finally {
      setIsPending(false);
    }
  }

  async function handleSignOut() {
    if (!auth) {
      setAuthError("Firebase auth is not initialized.");
      return;
    }

    try {
      setIsPending(true);
      setAuthError("");
      await signOut(auth);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sign-out failed";
      setAuthError(message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <header className="border-b border-line/80 bg-surface/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[76rem] items-center justify-between gap-4 px-5 py-4 sm:px-6 lg:px-8">
        <nav className="flex items-center gap-6">
          <Link href="/" className="text-xl font-semibold tracking-tight text-foreground">
            VideoX
          </Link>
          <Link href="/watch" className="text-sm font-medium text-muted hover:text-foreground">
            Watch
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Upload />
              <span className="hidden rounded-full border border-line-strong/70 bg-surface-strong px-3 py-2 text-sm text-foreground/80 shadow-card md:inline">
                {user.displayName ?? user.email ?? "Signed in"}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isPending}
                className="rounded-full border border-line-strong/70 bg-surface-strong px-4 py-2 text-sm font-medium text-foreground disabled:opacity-60"
              >
                {isPending ? "Working..." : "Sign out"}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isPending}
              className="rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-card disabled:opacity-60"
            >
              {isPending ? "Connecting..." : "Sign in with Google"}
            </button>
          )}
        </div>
      </div>

      {authError ? (
        <p className="mx-auto w-full max-w-[76rem] px-5 pb-4 text-sm text-danger sm:px-6 lg:px-8">
          {authError}
        </p>
      ) : null}
    </header>
  );
}
