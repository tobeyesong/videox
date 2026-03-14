"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import UserAvatar from "@/app/ui/user-avatar";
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
    <header className="sticky top-0 z-40 border-b border-line/75 bg-surface/88 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[76rem] items-center justify-between gap-4 px-5 py-4 sm:px-6 lg:px-8">
        <nav className="flex items-center gap-6">
          <Link
            href="/"
            className="inline-flex items-center gap-3 text-xl font-semibold tracking-tight text-foreground"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-brand text-sm font-bold text-white shadow-card">
              VX
            </span>
            <span>VideoX</span>
          </Link>
          <Link href="/#library" className="text-sm font-medium text-muted hover:text-foreground">
            Library
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Upload />
              <UserAvatar
                displayName={user.displayName}
                email={user.email}
                photoUrl={user.photoURL}
              />
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isPending}
                className="text-sm font-medium text-muted disabled:opacity-60 hover:text-foreground"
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
