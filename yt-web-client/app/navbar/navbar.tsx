"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { ArrowRightStartOnRectangleIcon } from "@heroicons/react/24/outline";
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

  const accountLabel =
    user?.displayName?.trim().split(/\s+/)[0] ||
    user?.email?.trim().split("@")[0] ||
    "Account";

  return (
    <header className="sticky top-0 z-40 px-5 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-[76rem] rounded-[2rem] border border-line/80 bg-surface-strong/94 px-4 py-4 shadow-panel backdrop-blur-xl sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-3 text-lg font-semibold tracking-tight text-foreground sm:text-xl"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-[1.35rem] bg-brand text-sm font-bold text-white shadow-card">
                VX
              </span>
              <span>VideoX</span>
            </Link>
            <p className="mt-2 hidden text-xs font-semibold uppercase tracking-[0.24em] text-brand-ink/80 sm:block">
              Direct upload, visible state, processed playback
            </p>
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            {user ? (
              <>
                <Upload user={user} />
                <Menu as="div" className="relative">
                  <MenuButton className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-surface px-2 py-2 text-sm font-medium text-foreground shadow-card focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15">
                    <UserAvatar
                      displayName={user.displayName}
                      email={user.email}
                      photoUrl={user.photoURL}
                      className="h-8 w-8 sm:h-9 sm:w-9"
                    />
                    <span className="hidden sm:block">{accountLabel}</span>
                    <ChevronDownIcon aria-hidden="true" className="h-4 w-4 text-muted" />
                  </MenuButton>

                  <MenuItems
                    transition
                    className="absolute right-0 z-20 mt-2 w-64 origin-top-right rounded-[1.25rem] border border-line/80 bg-surface-strong p-2 shadow-panel outline-none transition data-[closed]:scale-95 data-[closed]:opacity-0 data-[enter]:duration-100 data-[leave]:duration-75"
                  >
                    <div className="rounded-[1rem] px-3 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">
                        Signed in
                      </p>
                      <p className="mt-2 text-sm font-semibold text-foreground">
                        {user.displayName?.trim() || "VideoX user"}
                      </p>
                      {user.email ? (
                        <p className="mt-1 truncate text-sm text-muted">{user.email}</p>
                      ) : null}
                    </div>

                    <div className="mt-1 border-t border-line/70 pt-2">
                      <MenuItem>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          disabled={isPending}
                          className="flex w-full items-center gap-3 rounded-[0.95rem] px-3 py-2.5 text-sm font-medium text-foreground data-[focus]:bg-background data-[focus]:outline-none disabled:opacity-60"
                        >
                          <ArrowRightStartOnRectangleIcon
                            aria-hidden="true"
                            className="h-4 w-4 text-muted"
                          />
                          {isPending ? "Signing out..." : "Sign out"}
                        </button>
                      </MenuItem>
                    </div>
                  </MenuItems>
                </Menu>
              </>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isPending}
                className="rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-card disabled:opacity-60"
              >
                {isPending ? (
                  "Connecting..."
                ) : (
                  <>
                    <span className="sm:hidden">Sign in</span>
                    <span className="hidden sm:inline">Sign in with Google</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {authError ? (
        <p className="mx-auto w-full max-w-[76rem] px-1 pb-2 pt-3 text-sm text-danger sm:px-2">
          {authError}
        </p>
      ) : null}
    </header>
  );
}
