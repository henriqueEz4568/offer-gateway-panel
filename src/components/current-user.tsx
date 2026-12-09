"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { User } from "@/lib/types";

const CurrentUserContext = createContext<User | null>(null);

export function CurrentUserProvider({
  children,
  user,
}: {
  children: ReactNode;
  user: User | null;
}) {
  return <CurrentUserContext value={user}>{children}</CurrentUserContext>;
}

export function useCurrentUser() {
  return useContext(CurrentUserContext);
}
