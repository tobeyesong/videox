"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { ArrowRightStartOnRectangleIcon } from "@heroicons/react/24/outline";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { canUploadVideos } from "@/lib/upload-access";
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
  const canCurrentUserUpload = canUploadVideos(user?.email);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/86 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-[90rem] px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center gap-4">
          <div className="flex min-w-0 flex-1 items-center">
            <Link
              href="/"
              aria-label="Homepage"
              className="inline-flex min-h-11 items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
            >
              <span className="inline-grid size-8 place-items-center rounded-lg bg-brand text-[0.6875rem] font-semibold tracking-[-0.04em] text-white">
                V/X
              </span>
              <span>VideoX</span>
            </Link>
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
            <Link href="/#library" className="text-sm text-muted hover:text-foreground">
              Library
            </Link>
            <Link href="/#pipeline" className="text-sm text-muted hover:text-foreground">
              Pipeline
            </Link>
          </nav>

          <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
            {user ? (
              <>
                {canCurrentUserUpload ? <Upload user={user} /> : null}
                <Menu as="div" className="relative">
                  <MenuButton className="relative inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-1.5 py-1 text-sm font-medium text-foreground hover:border-line-strong hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <span className="absolute left-1/2 top-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden" aria-hidden="true" />
                    <UserAvatar
                      displayName={user.displayName}
                      email={user.email}
                      photoUrl={user.photoURL}
                      className="size-8 border-0 shadow-none sm:size-8"
                    />
                    <span className="hidden sm:block">{accountLabel}</span>
                    <ChevronDownIcon aria-hidden="true" className="mr-1 size-4 text-muted" />
                  </MenuButton>

                  <MenuItems
                    transition
                    className="absolute right-0 z-20 mt-2 w-64 origin-top-right rounded-xl border border-line bg-surface-strong p-2 shadow-panel outline-none transition data-closed:scale-95 data-closed:opacity-0 data-enter:duration-100 data-leave:duration-75"
                  >
                    <div className="rounded-lg px-3 py-3">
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
                          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground data-focus:bg-background data-focus:outline-none disabled:opacity-60"
                        >
                          <ArrowRightStartOnRectangleIcon
                            aria-hidden="true"
                            className="size-4 text-muted"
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
                className="min-h-11 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white transition-[scale,background-color] duration-150 hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:not-disabled:scale-[0.96] disabled:opacity-60"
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
        {authError ? (
          <p className="border-t border-danger/20 py-2 text-sm text-danger">{authError}</p>
        ) : null}
      </div>
    </header>
  );
}
