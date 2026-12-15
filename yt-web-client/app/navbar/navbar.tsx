"use client";

import { usePathname } from "next/navigation";
import { LibrarySearch, useLibrary } from "../ui/library-state";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { ArrowRightStartOnRectangleIcon, Bars3Icon } from "@heroicons/react/24/outline";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { canUploadVideos } from "@/lib/upload-access";
import UserAvatar from "@/app/ui/user-avatar";
import Upload from "./upload";

export default function Navbar() {
  const home = usePathname() === "/";
  const { collapsed, setCollapsed, setQuery, setFilter } = useLibrary();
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
    user?.displayName?.trim().split(/\s+/)[0] || user?.email?.trim().split("@")[0] || "Account";
  const canCurrentUserUpload = canUploadVideos(user?.email);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/95 backdrop-blur-xl">
      <div className="w-full px-4 sm:px-6">
        <div className="library-bar" data-owner={canCurrentUserUpload}>
          <div className="flex items-center gap-3">
            {home && (
              <button
                type="button"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!collapsed}
                aria-controls="library-filters"
                className="-ml-2 hidden size-11 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-strong hover:text-foreground min-[900px]:grid"
                onClick={() => setCollapsed(!collapsed)}
              >
                <Bars3Icon aria-hidden className="size-6" />
              </button>
            )}
            <Link
              href="/"
              aria-label="VideoX home"
              className="inline-flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight"
              onClick={() => {
                setQuery("");
                setFilter("All");
              }}
            >
              <svg viewBox="0 0 44 32" aria-hidden className="h-7 w-9 fill-brand">
                <path d="M0 3h7l5 16 5-16h7l-9 26H9zM25 3h7l3 7 3-7h6l-6 13 6 13h-7l-3-7-4 7h-7l8-13z" />
              </svg>
              <span className={canCurrentUserUpload ? "hidden min-[480px]:inline" : ""}>
                VideoX
              </span>
            </Link>
          </div>
          {home && <LibrarySearch />}
          <div className="library-account flex items-center justify-end gap-2 sm:gap-3">
            {user ? (
              <>
                {canCurrentUserUpload ? <Upload user={user} /> : null}
                <Menu as="div" className="relative">
                  <MenuButton className="relative inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-1.5 py-1 text-sm font-medium text-foreground hover:border-line-strong hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <span
                      className="absolute left-1/2 top-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
                      aria-hidden="true"
                    />
                    <UserAvatar
                      displayName={user.displayName}
                      email={user.email}
                      photoUrl={user.photoURL}
                      className="size-8 border-0 shadow-none sm:size-8"
                    />
                    <span className="hidden max-w-24 truncate lg:block">{accountLabel}</span>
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
                className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background transition-[scale,background-color] duration-150 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:not-disabled:scale-[0.96] disabled:opacity-60"
              >
                {isPending ? (
                  "Connecting..."
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" aria-hidden className="size-[18px]">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.19 3.32v2.77h3.57c2.09-1.92 3.26-4.76 3.26-8.1z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.15a11.01 11.01 0 0 0 0 9.86z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.58 10.58 0 0 0 12 1a11 11 0 0 0-9.85 6.07l3.69 2.84A6.52 6.52 0 0 1 12 5.38z"
                      />
                    </svg>
                    <span className="sm:hidden">
                      Sign in<span className="sr-only"> with Google</span>
                    </span>
                    <span className="hidden sm:inline">Sign in with Google</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
        {authError ? (
          <p role="alert" className="border-t border-danger/20 py-2 text-sm text-danger">
            {authError}
          </p>
        ) : null}
      </div>
    </header>
  );
}
